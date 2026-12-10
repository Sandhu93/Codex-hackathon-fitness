import type { FastifyInstance } from "fastify";
import {
  createPatientSchema, consentSchema, limitsSchema, loginSchema, patientParamsSchema,
} from "@acl-rehab/shared";
import type { ConsentBody, CreatePatientBody, LimitsBody, LoginBody } from "@acl-rehab/shared";
import type { Database } from "../db.ts";
import { PublicHttpError } from "../errors.ts";
import {
  audit, readSessionToken, requireActor, requirePatient, requireRole, sessionCookie, SESSION_DURATION_MS,
} from "../access.ts";
import { asMicroamps, hashSessionToken, sessionToken, tightenedLimits, verifyPassword } from "../policy.ts";

interface PatientParams {
  patientId: string;
}

function createLoginLimiter() {
  const buckets = new Map<string, { attempts: number; expiresAt: number }>();
  const intervalMs = 10 * 60 * 1000;
  let nextSweep = 0;
  return (key: string, max: number): boolean => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [existingKey, bucket] of buckets) {
        if (bucket.expiresAt <= now) buckets.delete(existingKey);
      }
      nextSweep = now + 60_000;
    }
    const existing = buckets.get(key);
    if (!existing || existing.expiresAt <= now) {
      if (buckets.size >= 10_000) return false;
      buckets.set(key, { attempts: 1, expiresAt: now + intervalMs });
      return true;
    }
    if (existing.attempts >= max) return false;
    existing.attempts += 1;
    return true;
  };
}

function publicLimits<T extends { maxCurrentChannelAUa: number; maxCurrentChannelBUa: number }>(limits: T) {
  const { maxCurrentChannelAUa, maxCurrentChannelBUa, ...values } = limits;
  return {
    ...values,
    maxCurrentChannelAMa: maxCurrentChannelAUa / 1000,
    maxCurrentChannelBMa: maxCurrentChannelBUa / 1000,
  };
}

function isUniqueError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function validatedMicroamps(valueMa: number): number {
  try {
    return asMicroamps(valueMa);
  } catch {
    throw new PublicHttpError(422, "Enter current in mA with up to three decimal places.");
  }
}

export async function registerCoreRoutes(app: FastifyInstance, db: Database, options: { secureCookies: boolean }) {
  const allowLogin = createLoginLimiter();
  const prefix = "/api/v1";
  const patientPath = `${prefix}/patients/:patientId`;
  const cookieMaxAgeSeconds = SESSION_DURATION_MS / 1000;

  app.post<{ Body: LoginBody }>(`${prefix}/auth/login`, { schema: { body: loginSchema } }, async (request, reply) => {
    const username = request.body.username.toLowerCase().trim();
    if (!allowLogin(`ip:${request.ip}`, 35) || !allowLogin(`username:${username}`, 8)) {
      return reply.code(429).header("Retry-After", "600").send({ error: "Too many attempts. Try again later." });
    }
    const user = await db.user.findUnique({
      where: { username },
      include: { memberships: { include: { clinic: true }, orderBy: { clinicId: "asc" } } },
    });
    const authentic = verifyPassword(request.body.password, user?.passwordHash);
    const memberships = user?.memberships.filter(candidate => candidate.doctor || candidate.physio) ?? [];
    if (authentic && !request.body.clinicCode && memberships.length > 1) {
      return reply.code(422).send({ error: "Enter a clinic code to select a clinic." });
    }
    const membership = memberships.find(candidate => !request.body.clinicCode || candidate.clinic.code === request.body.clinicCode);
    if (!authentic || !user || !membership) {
      return reply.code(401).send({ error: "Check your sign-in details." });
    }

    const token = sessionToken();
    const previousToken = readSessionToken(request);
    await db.$transaction(async transaction => {
      if (previousToken) await transaction.authSession.deleteMany({ where: { tokenHash: hashSessionToken(previousToken) } });
      await transaction.authSession.create({
        data: {
          tokenHash: hashSessionToken(token),
          clinicId: membership.clinicId,
          userId: user.id,
          expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
        },
      });
    });
    return reply.header("Set-Cookie", sessionCookie(token, cookieMaxAgeSeconds, options.secureCookies)).send({
      clinicCode: membership.clinic.code,
      displayName: user.displayName,
      roles: [membership.doctor ? "doctor" : null, membership.physio ? "physio" : null].filter(Boolean),
    });
  });

  app.post(`${prefix}/auth/logout`, async (request, reply) => {
    const current = readSessionToken(request);
    if (current) await db.authSession.deleteMany({ where: { tokenHash: hashSessionToken(current) } });
    return reply.header("Set-Cookie", sessionCookie("", 0, options.secureCookies)).code(204).send();
  });

  app.get(`${prefix}/me`, async (request, reply) => {
    const actor = await requireActor(request, reply, db);
    if (!actor) return;
    const clinic = await db.clinic.findUniqueOrThrow({ where: { id: actor.clinicId } });
    return { clinicCode: clinic.code, displayName: actor.displayName, roles: actor.roles };
  });

  app.get(`${prefix}/patients`, async (request, reply) => {
    const actor = await requireActor(request, reply, db);
    if (!actor) return;
    return {
      patients: await db.patient.findMany({
        where: { clinicId: actor.clinicId, assignments: { some: { userId: actor.userId } } },
        select: { id: true, code: true, createdAt: true },
        orderBy: { code: "asc" },
      }),
    };
  });

  app.post<{ Body: CreatePatientBody }>(`${prefix}/patients`, {
    schema: { body: createPatientSchema },
  }, async (request, reply) => {
    const actor = await requireActor(request, reply, db);
    if (!actor) return;
    try {
      const patient = await db.$transaction(async transaction => {
        const record = await transaction.patient.create({
          data: { clinicId: actor.clinicId, code: request.body.code },
          select: { id: true, code: true, createdAt: true },
        });
        await transaction.assignment.create({ data: { clinicId: actor.clinicId, patientId: record.id, userId: actor.userId } });
        await audit(transaction, actor, { patientId: record.id, action: "patient.created", subjectId: record.id });
        return record;
      });
      return reply.code(201).send(patient);
    } catch (error) {
      if (isUniqueError(error)) return reply.code(409).send({ error: "That patient code is already in use." });
      throw error;
    }
  });

  app.get<{ Params: PatientParams }>(patientPath, {
    schema: { params: patientParamsSchema },
  }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    return { id: scope.patient.id, code: scope.patient.code, createdAt: scope.patient.createdAt };
  });

  app.get<{ Params: PatientParams }>(`${patientPath}/limits`, {
    schema: { params: patientParamsSchema },
  }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    const latest = await db.limitRevision.findFirst({
      where: { clinicId: scope.actor.clinicId, patientId: scope.patient.id },
      orderBy: { revision: "desc" },
    });
    return { limits: latest ? publicLimits(latest) : null };
  });

  app.put<{ Params: PatientParams; Body: LimitsBody }>(`${patientPath}/limits`, {
    schema: { params: patientParamsSchema, body: limitsSchema },
  }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope || !requireRole(reply, scope.actor, "doctor")) return;
    const { actor, patient } = scope;
    const { maxCurrentChannelAMa, maxCurrentChannelBMa, ...values } = request.body;
    if ((!values.stimulationAllowed || !values.legLiftsAllowed) && values.pulseDuringLiftsAllowed) {
      return reply.code(422).send({ error: "Pulse during lifts requires stimulation and leg lifts to be allowed." });
    }
    const safetyValues = {
      ...values,
      maxCurrentChannelAUa: validatedMicroamps(maxCurrentChannelAMa),
      maxCurrentChannelBUa: validatedMicroamps(maxCurrentChannelBMa),
    };
    const limits = await db.$transaction(async transaction => {
      const previous = await transaction.limitRevision.findFirst({
        where: { clinicId: actor.clinicId, patientId: patient.id },
        orderBy: { revision: "desc" },
      });
      const current = await transaction.limitRevision.create({
        data: {
          ...safetyValues,
          clinicId: actor.clinicId,
          patientId: patient.id,
          authorUserId: actor.userId,
          revision: (previous?.revision ?? 0) + 1,
          tightened: previous !== null && tightenedLimits(previous, safetyValues),
        },
      });
      await audit(transaction, actor, {
        patientId: patient.id, action: "limits.updated", subjectId: current.id, role: "doctor",
        detail: { previousRevision: previous?.revision ?? null, revision: current.revision, tightened: current.tightened },
      });
      return current;
    });
    return reply.code(201).send({ limits: publicLimits(limits) });
  });

  app.get<{ Params: PatientParams }>(`${patientPath}/consent`, {
    schema: { params: patientParamsSchema },
  }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    const consent = await db.consentRecord.findFirst({
      where: { clinicId: scope.actor.clinicId, patientId: scope.patient.id },
      orderBy: { createdAt: "desc" },
    });
    return { consent };
  });

  app.post<{ Params: PatientParams; Body: ConsentBody }>(`${patientPath}/consent`, {
    schema: { params: patientParamsSchema, body: consentSchema },
  }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    const { actor, patient } = scope;
    const consentedAt = new Date(request.body.consentedAt);
    if (Number.isNaN(consentedAt.getTime()) || consentedAt.getTime() > Date.now()) {
      return reply.code(422).send({ error: "Enter a valid consent date and time." });
    }
    const consent = await db.$transaction(async transaction => {
      const where = { clinicId: actor.clinicId, patientId: patient.id, withdrawnAt: null };
      if (await transaction.consentRecord.findFirst({ where })) return null;
      const saved = await transaction.consentRecord.create({
        data: { ...request.body, consentedAt, clinicId: actor.clinicId, patientId: patient.id, recordedByUserId: actor.userId },
      });
      await audit(transaction, actor, { patientId: patient.id, action: "consent.recorded", subjectId: saved.id });
      return saved;
    }).catch(error => {
      if (isUniqueError(error)) return null;
      throw error;
    });
    if (!consent) return reply.code(409).send({ error: "Active consent is already recorded." });
    return reply.code(201).send({ consent });
  });

  app.post<{ Params: PatientParams }>(`${patientPath}/consent/withdraw`, {
    schema: { params: patientParamsSchema },
  }, async (request, reply) => {
    const scope = await requirePatient(request, reply, db, request.params.patientId);
    if (!scope) return;
    const { actor, patient } = scope;
    await db.$transaction(async transaction => {
      const active = await transaction.consentRecord.findFirst({
        where: { clinicId: actor.clinicId, patientId: patient.id, withdrawnAt: null },
      });
      if (!active) return;
      await transaction.consentRecord.update({
        where: { id: active.id },
        data: { withdrawnAt: new Date(), withdrawnByUserId: actor.userId },
      });
      await audit(transaction, actor, { patientId: patient.id, action: "consent.withdrawn", subjectId: active.id });
    });
    return reply.code(204).send();
  });
}
