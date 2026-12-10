import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  patientParamsSchema,
  reportConflictParamsSchema,
  reportEnvelopeSchema,
  reportParamsSchema,
  reportPlaintextSchema,
  type PlanCreateBody,
  type ReportConflictParams,
  type ReportEnvelope,
  type ReportParams,
  type ReportPlaintext,
} from '@acl-rehab/shared';
import type { TreatmentPlan } from '../generated/prisma/client.ts';
import { audit, requirePatient } from './access.ts';
import { canonicalJson, contentHash, FormatError, REPORT_MAX_BYTES, type DomainCrypto } from './crypto.ts';
import type { Database } from './db.ts';
import { ReportValidationError, validateSessionReport } from './report-policy.ts';

const route = '/api/v1/patients/:patientId/reports';

class ReportError extends Error {
  readonly statusCode: number;
  readonly reason: string;

  constructor(statusCode: number, reason: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.reason = reason;
  }
}

export function readReportPlaintext(request: FastifyRequest, value: unknown): ReportPlaintext {
  const check = request.compileValidationSchema(reportPlaintextSchema, 'body');
  if (!check(value)) throw new ReportError(400, 'invalid_schema', 'The decrypted report has an unsupported structure.');
  return value as ReportPlaintext;
}

function uniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error
    && (error.code === 'P2002' || error.code === 'P2034' || error.code === 'SQLITE_BUSY');
}

export function registerReportRoutes(app: FastifyInstance, db: Database, crypto: DomainCrypto) {
  app.post<{ Params: { patientId: string }, Body: ReportEnvelope }>(
    route,
    { bodyLimit: REPORT_MAX_BYTES, schema: { tags: ['Reports'], params: patientParamsSchema, body: reportEnvelopeSchema } },
    async (request, reply) => {
      const access = await requirePatient(request, reply, db, request.params.patientId);
      if (!access) return;
      const { actor, patient } = access;
      const scope = { clinicId: actor.clinicId, patientId: patient.id };
      try {
        let plaintext: unknown;
        try {
          plaintext = await crypto.openReport(request.body);
        } catch {
          throw new ReportError(400, 'unreadable', 'The report could not be decrypted.');
        }
        const report = readReportPlaintext(request, plaintext);
        if (report.recipient_kid !== request.body.recipient_kid) {
          throw new ReportError(400, 'wrong_recipient', 'The report recipient does not match.');
        }
        if (report.patient_code !== patient.code) {
          throw new ReportError(400, 'wrong_patient', 'This report belongs to a different patient.');
        }
        if (!report.simulated) {
          throw new ReportError(422, 'unsupported_device_data', 'This prototype accepts simulated reports only.');
        }
        let reportJson: string;
        let hash: string;
        try {
          reportJson = canonicalJson(report);
          hash = contentHash(report);
        } catch (error) {
          if (error instanceof FormatError) throw new ReportError(400, 'invalid_serialization', 'The report contains invalid text.');
          throw error;
        }

        const upload = async () => db.$transaction(async tx => {
          const consent = await tx.consentRecord.findFirst({ where: { ...scope, withdrawnAt: null } });
          if (!consent) throw new ReportError(409, 'no_consent', 'Record active consent before accepting reports.');
          const revision = await tx.treatmentPlan.findFirst({
            where: { ...scope, version: report.plan_version },
            include: { issuance: true, limitRevision: true },
          });
          if (!revision?.issuance || revision.issuance.recipientKeyId !== report.recipient_kid
            || revision.contentHash !== report.plan_hash || revision.limitRevision.revision !== report.limits_version) {
            throw new ReportError(400, 'wrong_plan', 'The report does not match an issued plan for this patient.');
          }
          try {
            validateSessionReport(report, revision.issuance, JSON.parse(revision.planJson) as PlanCreateBody, revision.limitRevision);
          } catch (error) {
            if (error instanceof ReportValidationError) throw new ReportError(422, 'plan_mismatch', error.message);
            throw error;
          }

          const saved = await tx.uploadedReport.findUnique({
            where: { clinicId_sessionId: { clinicId: actor.clinicId, sessionId: report.session_id } },
          });
          if (saved) {
            if (saved.patientId !== patient.id) {
              throw new ReportError(400, 'invalid_session', 'The report session identifier cannot be accepted.');
            }
            if (saved.contentHash === hash) {
              await audit(tx, actor, { patientId: patient.id, action: 'report.duplicate', subjectId: saved.id });
              return { outcome: 'duplicate' as const, reportId: saved.id };
            }
            const conflict = await tx.reportConflict.upsert({
              where: { reportId_contentHash: { reportId: saved.id, contentHash: hash } },
              create: { reportId: saved.id, contentHash: hash, candidateJson: reportJson, uploaderUserId: actor.userId },
              update: {},
            });
            await audit(tx, actor, {
              patientId: patient.id, action: 'report.conflict', subjectId: saved.id, detail: { conflictId: conflict.id },
            });
            return { outcome: 'conflict' as const, reportId: saved.id, conflictId: conflict.id };
          }

          let install = await tx.patientInstall.findUnique({
            where: { patientId_installId: { patientId: patient.id, installId: report.install_id } },
          });
          let newInstall = false;
          if (!install) {
            const previous = await tx.patientInstall.findFirst({ where: scope, select: { id: true } });
            newInstall = previous !== null;
            install = await tx.patientInstall.create({
              data: { ...scope, installId: report.install_id, flaggedAt: newInstall ? new Date() : null },
            });
          }
          const accepted = await tx.uploadedReport.create({
            data: {
              ...scope, planId: revision.id, patientInstallId: install.id, sessionId: report.session_id,
              contentHash: hash, reportJson, simulated: true, uploaderUserId: actor.userId,
            },
          });
          await audit(tx, actor, {
            patientId: patient.id, action: 'report.accepted', subjectId: accepted.id,
            detail: { planVersion: revision.version, newInstall },
          });
          if (newInstall) {
            await audit(tx, actor, { patientId: patient.id, action: 'report.new_install', subjectId: install.id });
          }
          return { outcome: 'accepted' as const, reportId: accepted.id, newInstall };
        });

        // An upload racing with another request must be reclassified against
        // the committed winner rather than replacing it or leaking an error.
        let result: Awaited<ReturnType<typeof upload>>;
        try {
          result = await upload();
        } catch (error) {
          if (!uniqueConflict(error)) throw error;
          result = await upload();
        }
        if (result.outcome === 'conflict') {
          return reply.code(409).send({ ...result, message: 'This file differs from the saved session. The saved report was kept.' });
        }
        return reply.code(result.outcome === 'accepted' ? 201 : 200).send(result);
      } catch (error) {
        if (!(error instanceof ReportError)) throw error;
        await audit(db, actor, {
          patientId: patient.id, action: 'report.refused', subjectId: patient.id, detail: { reason: error.reason },
        });
        return reply.code(error.statusCode).send({ error: error.message });
      }
    },
  );

  app.get<{ Params: { patientId: string } }>(
    route,
    { schema: { tags: ['Reports'], params: patientParamsSchema } },
    async (request, reply) => {
      const access = await requirePatient(request, reply, db, request.params.patientId);
      if (!access) return;
      const reports = await db.uploadedReport.findMany({
        where: { clinicId: access.actor.clinicId, patientId: access.patient.id },
        orderBy: { receivedAt: 'desc' },
        select: {
          id: true, sessionId: true, receivedAt: true, simulated: true,
          plan: { select: { version: true } },
          patientInstall: { select: { flaggedAt: true } },
          conflicts: { select: { id: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
        },
      });
      return { reports };
    },
  );

  app.get<{ Params: ReportParams }>(
    route + '/:reportId',
    { schema: { tags: ['Reports'], params: reportParamsSchema } },
    async (request, reply) => {
      const access = await requirePatient(request, reply, db, request.params.patientId);
      if (!access) return;
      const saved = await db.uploadedReport.findFirst({
        where: { id: request.params.reportId, clinicId: access.actor.clinicId, patientId: access.patient.id },
      });
      if (!saved) return reply.code(404).send({ error: 'Report not found.' });
      reply.header('Cache-Control', 'no-store');
      return { id: saved.id, receivedAt: saved.receivedAt, report: JSON.parse(saved.reportJson) as ReportPlaintext };
    },
  );

  app.get<{ Params: ReportConflictParams }>(
    route + '/:reportId/conflicts/:conflictId',
    { schema: { tags: ['Reports'], params: reportConflictParamsSchema } },
    async (request, reply) => {
      const access = await requirePatient(request, reply, db, request.params.patientId);
      if (!access) return;
      const conflict = await db.reportConflict.findFirst({
        where: {
          id: request.params.conflictId,
          report: { id: request.params.reportId, clinicId: access.actor.clinicId, patientId: access.patient.id },
        },
        include: { report: { select: { reportJson: true } } },
      });
      if (!conflict) return reply.code(404).send({ error: 'Report difference not found.' });
      reply.header('Cache-Control', 'no-store');
      return {
        id: conflict.id, createdAt: conflict.createdAt,
        saved: JSON.parse(conflict.report.reportJson) as ReportPlaintext,
        candidate: JSON.parse(conflict.candidateJson) as ReportPlaintext,
      };
    },
  );
}

export async function seedSimulatedReport(db: Database, plan: TreatmentPlan, input: {
  patientCode: string, uploaderUserId: string, limitsVersion: number,
}) {
  const installId = '239a4ede-40dc-4937-862f-7a58aae89c6f';
  const sessionId = '86b7fe77-c710-4746-8a21-d2db1b7c10fa';
  const scope = { clinicId: plan.clinicId, patientId: plan.patientId };
  const report: ReportPlaintext = {
    schema_version: 1, recipient_kid: 'synthetic-seed',
    session_id: sessionId, patient_code: input.patientCode, install_id: installId,
    plan_version: plan.version, plan_hash: plan.contentHash, limits_version: input.limitsVersion,
    app_version: 'seed', unit_version: 'simulator-seed', simulated: true,
    start_at: '2026-12-11T09:00:00+05:30', end_at: '2026-12-11T09:00:45+05:30', time_zone: 'Asia/Kolkata',
    authorization_state: 'valid_plan', status: 'completed', stop_reason: null,
    safety_check: null, swelling: { offset_ms: 1000, answer: 'no' },
    contractions: [], leg_lifts: null, knee_angles: [],
    pain_before: { offset_ms: 5000, rating: 2 }, pain_after: { offset_ms: 40_000, rating: 2 },
    button_events: [], pad_events: [], heart_rate_source: 'finger_clip',
    heart_rate_samples: [], resting_before: null, resting_after: null, sensor_gaps: [],
    weekly_pull_tests: [], phone_overrides: [],
  };
  return db.$transaction(async tx => {
    const install = await tx.patientInstall.upsert({
      where: { patientId_installId: { patientId: plan.patientId, installId } },
      create: { ...scope, installId }, update: {},
    });
    return tx.uploadedReport.upsert({
      where: { clinicId_sessionId: { clinicId: plan.clinicId, sessionId } },
      create: {
        ...scope, planId: plan.id, patientInstallId: install.id, sessionId, simulated: true,
        uploaderUserId: input.uploaderUserId, contentHash: contentHash(report), reportJson: canonicalJson(report),
      },
      update: {},
    });
  });
}
