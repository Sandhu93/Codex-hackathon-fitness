import type { FastifyInstance } from "fastify";
import { defaultFlagPolicy, flagPolicySchema, noteSchema, patientParamsSchema } from "@acl-rehab/shared";
import type { FlagPolicyBody, NoteBody, ReportPlaintext } from "@acl-rehab/shared";
import { audit, requireActor, requirePatient, requireRole } from "../access.ts";
import type { Database } from "../db.ts";
import { evaluateReviewFlags } from "../review-policy.ts";

interface PatientParams {
  patientId: string;
}

const patientPath = "/api/v1/patients/:patientId";
const patientSchema = { params: patientParamsSchema };

export async function registerReviewRoutes(app: FastifyInstance, db: Database) {
  app.get<{ Params: PatientParams }>(`${patientPath}/notes`, { schema: patientSchema }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    return {
      notes: await db.patientNote.findMany({
        where: { clinicId: scope.actor.clinicId, patientId: scope.patient.id },
        select: { id: true, text: true, authorName: true, createdAt: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
      }),
    };
  });

  app.post<{ Params: PatientParams; Body: NoteBody }>(`${patientPath}/notes`, {
    schema: { ...patientSchema, body: noteSchema },
  }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    const { actor, patient } = scope;
    const note = await db.$transaction(async transaction => {
      const record = await transaction.patientNote.create({
        data: {
          clinicId: actor.clinicId,
          patientId: patient.id,
          authorId: actor.userId,
          authorName: actor.displayName,
          text: request.body.text.trim(),
        },
        select: { id: true, text: true, authorName: true, createdAt: true },
      });
      await audit(transaction, actor, { patientId: patient.id, action: "note.created", subjectId: record.id });
      return record;
    });
    return reply.code(201).send(note);
  });

  app.get("/api/v1/flag-policy", async (request, reply) => {
    const actor = await requireActor(request, reply, db);
    if (!actor) return;
    const policy = await db.clinicFlagPolicy.findUnique({ where: { clinicId: actor.clinicId } });
    return { policy: policy ?? defaultFlagPolicy };
  });

  app.put<{ Body: FlagPolicyBody }>("/api/v1/flag-policy", {
    schema: { body: flagPolicySchema },
  }, async (request, reply) => {
    const actor = await requireActor(request, reply, db);
    if (!actor || !requireRole(reply, actor, "doctor")) return;
    return {
      policy: await db.$transaction(async transaction => {
        const values = { ...request.body, editedBy: actor.userId };
        const policy = await transaction.clinicFlagPolicy.upsert({
          where: { clinicId: actor.clinicId },
          create: { clinicId: actor.clinicId, ...values },
          update: values,
        });
        await audit(transaction, actor, { action: "flag_policy.updated", subjectId: actor.clinicId, role: "doctor" });
        return policy;
      }),
    };
  });

  app.get<{ Params: PatientParams }>(`${patientPath}/flags`, { schema: patientSchema }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    const { actor, patient } = scope;
    const [policy, report] = await Promise.all([
      db.clinicFlagPolicy.findUnique({ where: { clinicId: actor.clinicId } }),
      db.uploadedReport.findFirst({
        where: { clinicId: actor.clinicId, patientId: patient.id },
        orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
        select: { reportJson: true, receivedAt: true, sessionId: true },
      }),
    ]);
    return {
      sessionId: report?.sessionId ?? null,
      flags: evaluateReviewFlags({
        rules: policy ?? defaultFlagPolicy,
        latestReport: report ? JSON.parse(report.reportJson) as ReportPlaintext : null,
        lastReportReceivedAt: report?.receivedAt ?? null,
        enrolledAt: patient.createdAt,
        now: new Date(),
      }),
    };
  });

  app.get<{ Params: PatientParams }>(`${patientPath}/audit`, { schema: patientSchema }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    return {
      events: await db.auditEvent.findMany({
        where: { clinicId: scope.actor.clinicId, patientId: scope.patient.id },
        select: { id: true, action: true, actorUserId: true, actorRole: true, subjectId: true, createdAt: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
      }),
    };
  });
}
