import type { FastifyInstance } from 'fastify';
import {
  patientParamsSchema,
  planCreateSchema,
  planParamsSchema,
  type CurrentTable,
  type PlanCodeClaims,
  type PlanCreateBody,
  type PlanParams,
} from '@acl-rehab/shared';
import type { Clinic, LimitRevision, Patient, TreatmentPlan } from '../generated/prisma/client.ts';
import { audit, requirePatient, requireRole } from './access.ts';
import { canonicalJson, contentHash, FormatError, type DomainCrypto } from './crypto.ts';
import type { Database } from './db.ts';
import { PublicHttpError as PlanError } from './errors.ts';
import { channelCeiling, planViolation } from './plan-policy.ts';
import { tightenedLimits } from './policy.ts';

const daySeconds = 86_400;
const route = '/api/v1/patients/:patientId/plans';

function storedPlan(row: TreatmentPlan): PlanCreateBody {
  return JSON.parse(row.planJson) as PlanCreateBody;
}

function limitTuple(limits: LimitRevision): PlanCodeClaims['l'] {
  return [
    limits.revision, limits.stimulationAllowed, limits.kneeBendDegrees, limits.legLiftsAllowed,
    limits.pullTestAllowed, limits.pulseDuringLiftsAllowed, limits.topLevel,
    limits.maxCurrentChannelAUa, limits.maxCurrentChannelBUa,
  ];
}

function compactRanges(ranges: PlanCreateBody['override_ranges']): PlanCodeClaims['r'] {
  if (!ranges) return {};
  const currentA = ranges.channels?.A?.level_to_current_ua;
  const currentB = ranges.channels?.B?.level_to_current_ua;
  const compact: PlanCodeClaims['r'] = {};
  if (currentA || currentB) compact.m = [currentA ?? null, currentB ?? null];
  if (ranges.contractions) compact.c = ranges.contractions;
  if (ranges.hold_ms) compact.h = ranges.hold_ms;
  if (ranges.rest_ms) compact.s = ranges.rest_ms;
  if (ranges.ramp_up_ms) compact.u = ranges.ramp_up_ms;
  if (ranges.ramp_down_ms) compact.d = ranges.ramp_down_ms;
  return compact;
}

function requirePlanWithinLimits(plan: PlanCreateBody, limits: LimitRevision) {
  const violation = planViolation(plan, limits);
  if (violation) throw new PlanError(422, violation);
}

function revisionHash(patientId: string, clinicId: string, version: number, plan: PlanCreateBody, limits: LimitRevision) {
  return contentHash({ format: 1, patientId, clinicId, version, plan, limits: limitTuple(limits), simulated: true });
}

export function makePlanClaims(
  patient: Pick<Patient, 'code' | 'clinicId'>,
  revision: Pick<TreatmentPlan, 'version' | 'contentHash'>,
  plan: PlanCreateBody,
  limits: LimitRevision,
  clinic: Pick<Clinic, 'planValidityDays' | 'staleLiftsDays'>,
  recipientKeyId: string,
  now: Date,
): PlanCodeClaims {
  const i = Math.floor(now.getTime() / 1000);
  const { A, B } = plan.channels;
  return {
    v: 1,
    a: patient.clinicId,
    p: patient.code,
    n: revision.version,
    i,
    e: i + clinic.planValidityDays * daySeconds,
    g: clinic.staleLiftsDays * daySeconds,
    l: limitTuple(limits),
    t: [
      plan.mode === 'wake_up' ? 0 : 1, plan.knee_bend_degrees, plan.pulse_rate_hz,
      plan.pulse_width_us, plan.ramp_up_ms, plan.hold_ms, plan.ramp_down_ms, plan.rest_ms,
      plan.contractions, plan.days_per_week, plan.leg_lifts, plan.goal_angle_degrees ?? null,
      plan.max_output_ms ?? null, plan.min_rest_ms ?? null, plan.pull_test_allowed ?? false,
    ],
    m: [[A.enabled, A.muscle_label, A.level_to_current_ua], [B.enabled, B.muscle_label, B.level_to_current_ua]],
    r: compactRanges(plan.override_ranges),
    w: plan.weekly_strength_target_bps,
    h: revision.contentHash,
    k: recipientKeyId,
    s: true,
  };
}

function planResponse(row: TreatmentPlan) {
  return {
    id: row.id, version: row.version, planHash: row.contentHash,
    authorUserId: row.authorUserId, createdAt: row.createdAt, plan: storedPlan(row),
  };
}

function planVersion(value: string): number {
  const version = Number(value);
  if (!Number.isInteger(version) || version < 1 || version > 2_147_483_647) {
    throw new PlanError(400, 'Invalid plan version');
  }
  return version;
}

export function registerPlanRoutes(app: FastifyInstance, db: Database, crypto: DomainCrypto) {
  app.get<{ Params: { patientId: string } }>(
    route,
    { schema: { tags: ['Plans'], params: patientParamsSchema } },
    async (request, reply) => {
      const context = await requirePatient(request, reply, db, request.params.patientId);
      if (!context) return;
      const { patient, actor } = context;
      const scope = { clinicId: actor.clinicId, patientId: patient.id };
      const [plans, lastReport] = await Promise.all([
        db.treatmentPlan.findMany({
          where: scope,
          orderBy: { version: 'desc' },
          include: { signoff: true, review: true, issuance: { select: { issuedAt: true, expiresAt: true } } },
        }),
        db.uploadedReport.findFirst({
          where: scope,
          orderBy: { receivedAt: 'desc' },
          include: { plan: { include: { limitRevision: { select: { revision: true } } } } },
        }),
      ]);
      const lastPlanVersion = lastReport?.plan.version ?? null;
      const newerTightenedLimits = lastReport && await db.limitRevision.findFirst({
        where: { ...scope, revision: { gt: lastReport.plan.limitRevision.revision }, tightened: true },
        select: { id: true },
      });
      const firstSigned = plans.find(plan => plan.signoff !== null);
      return {
        plans: plans.map((plan, index) => ({
          ...planResponse(plan),
          signoff: plan.signoff,
          review: plan.review,
          issuance: plan.issuance,
          reviewStatus: plan.signoff ? 'signed_off'
            : !firstSigned && index === 0 ? 'waiting_for_sign_off'
            : !firstSigned || plan.version < firstSigned.version ? 'superseded'
            : plan.review ? 'reviewed' : 'changed_since_sign_off',
        })),
        lastReportPlanVersion: lastPlanVersion,
        phoneUpdateStatus: newerTightenedLimits ? 'Phone not updated: contact the patient' : null,
      };
    },
  );

  app.post<{ Params: { patientId: string }, Body: PlanCreateBody }>(
    route,
    { schema: { tags: ['Plans'], params: patientParamsSchema, body: planCreateSchema } },
    async (request, reply) => {
      const context = await requirePatient(request, reply, db, request.params.patientId);
      if (!context || !requireRole(reply, context.actor, 'physio')) return;
      const { patient, actor } = context;
      const plan = request.body;
      const scope = { clinicId: actor.clinicId, patientId: patient.id };
      const created = await db.$transaction(async tx => {
        const limits = await tx.limitRevision.findFirst({ where: scope, orderBy: { revision: 'desc' } });
        if (!limits) throw new PlanError(409, 'Set doctor limits before creating a plan');
        requirePlanWithinLimits(plan, limits);
        const previous = await tx.treatmentPlan.findFirst({ where: scope, orderBy: { version: 'desc' } });
        const version = (previous?.version ?? 0) + 1;
        const revision = await tx.treatmentPlan.create({
          data: {
            ...scope, version, limitRevisionId: limits.id, authorUserId: actor.userId,
            contentHash: revisionHash(patient.id, actor.clinicId, version, plan, limits),
            planJson: canonicalJson(plan),
          },
        });
        await audit(tx, actor, {
          patientId: patient.id, action: 'plan.created', subjectId: revision.id, role: 'physio',
          detail: { version, planHash: revision.contentHash, limitsVersion: limits.revision },
        });
        return revision;
      });
      return reply.code(201).send(planResponse(created));
    },
  );

  const planVersionSchema = { schema: { tags: ['Plans'], params: planParamsSchema } };

  app.post<{ Params: PlanParams }>(
    route + '/:version/sign-off', planVersionSchema, async (request, reply) => {
      const context = await requirePatient(request, reply, db, request.params.patientId);
      if (!context || !requireRole(reply, context.actor, 'doctor')) return;
      const { patient, actor } = context;
      const scope = { clinicId: actor.clinicId, patientId: patient.id };
      const version = planVersion(request.params.version);
      return db.$transaction(async tx => {
        const candidate = await tx.treatmentPlan.findFirst({ where: { ...scope, version }, include: { signoff: true } });
        if (!candidate) throw new PlanError(404, 'Plan not found');
        if (candidate.signoff) return candidate.signoff;
        const [firstSigned, latestPlan, currentLimits] = await Promise.all([
          tx.treatmentPlan.findFirst({ where: { ...scope, signoff: { isNot: null } } }),
          tx.treatmentPlan.findFirst({ where: scope, orderBy: { version: 'desc' } }),
          tx.limitRevision.findFirst({ where: scope, orderBy: { revision: 'desc' } }),
        ]);
        if (firstSigned) throw new PlanError(409, 'The first plan is already signed off. Review later plans instead.');
        if (latestPlan?.id !== candidate.id) throw new PlanError(409, 'Only the latest draft can be signed off');
        if (!currentLimits || currentLimits.id !== candidate.limitRevisionId) {
          throw new PlanError(409, 'Create a plan revision against the latest doctor limits');
        }
        requirePlanWithinLimits(storedPlan(candidate), currentLimits);
        const signoff = await tx.planSignoff.create({
          data: { planId: candidate.id, doctorId: actor.userId, version, contentHash: candidate.contentHash },
        });
        await audit(tx, actor, {
          patientId: patient.id, action: 'plan.signed_off', subjectId: candidate.id, role: 'doctor',
          detail: { version, planHash: candidate.contentHash },
        });
        return signoff;
      });
    },
  );

  app.post<{ Params: PlanParams }>(
    route + '/:version/review', planVersionSchema, async (request, reply) => {
      const context = await requirePatient(request, reply, db, request.params.patientId);
      if (!context || !requireRole(reply, context.actor, 'doctor')) return;
      const { patient, actor } = context;
      const scope = { clinicId: actor.clinicId, patientId: patient.id };
      const version = planVersion(request.params.version);
      return db.$transaction(async tx => {
        const plan = await tx.treatmentPlan.findFirst({ where: { ...scope, version }, include: { review: true } });
        if (!plan) throw new PlanError(404, 'Plan not found');
        if (plan.review) return plan.review;
        const signed = await tx.treatmentPlan.findFirst({ where: { ...scope, signoff: { isNot: null } } });
        if (!signed || signed.version >= version) throw new PlanError(409, 'A later revision is required for review');
        const review = await tx.planReview.create({ data: { planId: plan.id, doctorId: actor.userId } });
        await audit(tx, actor, {
          patientId: patient.id, action: 'plan.reviewed', subjectId: plan.id, role: 'doctor', detail: { version },
        });
        return review;
      });
    },
  );

  app.post<{ Params: PlanParams }>(
    route + '/:version/code', planVersionSchema, async (request, reply) => {
      const context = await requirePatient(request, reply, db, request.params.patientId);
      if (!context) return;
      const { patient, actor } = context;
      const scope = { clinicId: actor.clinicId, patientId: patient.id };
      const version = planVersion(request.params.version);
      const issuance = await db.$transaction(async tx => {
        const revision = await tx.treatmentPlan.findFirst({
          where: { ...scope, version }, include: { issuance: true, limitRevision: true },
        });
        if (!revision) throw new PlanError(404, 'Plan not found');
        const [limits, consent, signed, clinic, latest] = await Promise.all([
          tx.limitRevision.findFirst({ where: scope, orderBy: { revision: 'desc' } }),
          tx.consentRecord.findFirst({ where: { ...scope, withdrawnAt: null } }),
          tx.treatmentPlan.findFirst({ where: { ...scope, signoff: { isNot: null } } }),
          tx.clinic.findUniqueOrThrow({ where: { id: actor.clinicId } }),
          tx.treatmentPlan.findFirst({ where: scope, orderBy: { version: 'desc' }, select: { version: true } }),
        ]);
        if (!limits) throw new PlanError(409, 'Doctor limits are required before issuing a code');
        if (!consent) throw new PlanError(409, 'Record active consent before issuing a code');
        if (!signed || signed.version > version) throw new PlanError(409, 'The first plan must be signed off by a doctor');
        if (latest?.version !== revision.version) throw new PlanError(409, 'Only the latest plan can be issued');
        const plan = storedPlan(revision);
        requirePlanWithinLimits(plan, limits);
        if (tightenedLimits(revision.limitRevision, limits)) {
          throw new PlanError(409, 'Create a new plan revision using the tightened doctor limits');
        }
        const now = new Date();
        if (revision.issuance) {
          if (revision.issuance.expiresAt <= now) throw new PlanError(409, 'Create a new plan version to renew the code');
          return revision.issuance;
        }
        const claims = makePlanClaims(patient, revision, plan, revision.limitRevision, clinic, crypto.recipientKeyId, now);
        let token: string;
        try {
          token = await crypto.signPlan(claims);
        } catch (error) {
          if (error instanceof FormatError) throw new PlanError(422, error.message);
          throw error;
        }
        const issued = await tx.planIssuance.create({
          data: {
            planId: revision.id, issuerUserId: actor.userId, signingKeyId: crypto.signingKeyId,
            recipientKeyId: crypto.recipientKeyId, token, issuedAt: new Date(claims.i * 1000),
            expiresAt: new Date(claims.e * 1000), liftsGraceUntil: new Date((claims.e + claims.g) * 1000),
          },
        });
        await audit(tx, actor, {
          patientId: patient.id, action: 'plan.code_issued', subjectId: revision.id,
          detail: { version, signingKeyId: crypto.signingKeyId, expiresAt: issued.expiresAt.toISOString() },
        });
        return issued;
      });
      reply.header('Cache-Control', 'no-store');
      return { code: issuance.token, expiresAt: issuance.expiresAt, liftsGraceUntil: issuance.liftsGraceUntil };
    },
  );
}

interface SeedInput {
  clinicId: string;
  patientId: string;
  limits: LimitRevision;
  physioUserId: string;
  doctorUserId: string;
}

export async function seedSimulatedPlan(db: Database, input: SeedInput): Promise<TreatmentPlan> {
  const { clinicId, patientId, limits, physioUserId, doctorUserId } = input;
  const maxCurrentA = Math.min(75_000, channelCeiling(limits, 'A'));
  const useChannelA = limits.stimulationAllowed && maxCurrentA > 0;
  const tableA = Array.from({ length: 10 }, (_, index) => useChannelA && index < limits.topLevel
    ? Math.max(1, Math.floor(maxCurrentA * (index + 1) / limits.topLevel))
    : null) as CurrentTable;
  const tableB = Array.from({ length: 10 }, () => null) as CurrentTable;
  const plan: PlanCreateBody = {
    mode: 'wake_up', knee_bend_degrees: limits.kneeBendDegrees,
    pulse_rate_hz: 75, pulse_width_us: 400, ramp_up_ms: 2000, hold_ms: 12_000,
    ramp_down_ms: 2000, rest_ms: 50_000, contractions: useChannelA ? 10 : 0,
    days_per_week: 3, leg_lifts: limits.legLiftsAllowed ? 10 : 0, pull_test_allowed: limits.pullTestAllowed,
    max_output_ms: 20_000, min_rest_ms: 12_000,
    channels: {
      A: { enabled: useChannelA, muscle_label: 'Quadriceps', level_to_current_ua: tableA },
      B: { enabled: false, muscle_label: '', level_to_current_ua: tableB },
    },
    weekly_strength_target_bps: 8_000,
  };
  requirePlanWithinLimits(plan, limits);
  const version = 1;
  const hash = revisionHash(patientId, clinicId, version, plan, limits);
  return db.treatmentPlan.upsert({
    where: { patientId_version: { patientId, version } },
    create: {
      clinicId, patientId, version, limitRevisionId: limits.id, authorUserId: physioUserId,
      contentHash: hash, planJson: canonicalJson(plan),
      signoff: { create: { doctorId: doctorUserId, version, contentHash: hash } },
    },
    update: {},
  });
}
