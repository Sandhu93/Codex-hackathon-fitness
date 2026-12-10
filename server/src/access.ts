import type { FastifyReply, FastifyRequest } from "fastify";
import type { Database } from "./db.ts";
import { canAccessPatient, hasRole, hashSessionToken } from "./policy.ts";
import type { AuthenticatedActor, Role } from "./policy.ts";

export const SESSION_COOKIE = "acl_session";
export const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

export interface Actor extends AuthenticatedActor {
  displayName: string;
}

export function readSessionToken(request: FastifyRequest): string | undefined {
  const cookies = request.headers.cookie?.split(";");
  return cookies?.map(cookie => cookie.trim()).find(cookie => cookie.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
}

export function sessionCookie(token: string, maxAgeSeconds: number, secure: boolean): string {
  const attributes = [`${SESSION_COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAgeSeconds}`];
  if (secure) attributes.push("Secure");
  return attributes.join("; ");
}

export async function requireActor(request: FastifyRequest, reply: FastifyReply, db: Database): Promise<Actor | null> {
  const token = readSessionToken(request);
  const session = token && /^[A-Za-z0-9_-]{43}$/.test(token)
    ? await db.authSession.findUnique({
        where: { tokenHash: hashSessionToken(token) },
        include: { membership: { include: { user: true } } },
      })
    : null;
  if (!session || session.expiresAt.getTime() <= Date.now()) {
    reply.code(401).send({ error: "Sign in to continue." });
    return null;
  }
  const roles: Role[] = [];
  if (session.membership.doctor) roles.push("doctor");
  if (session.membership.physio) roles.push("physio");
  if (roles.length === 0) {
    reply.code(403).send({ error: "This account has no clinic permissions." });
    return null;
  }
  return {
    clinicId: session.clinicId,
    userId: session.userId,
    displayName: session.membership.user.displayName,
    roles,
  };
}

export function requireRole(reply: FastifyReply, actor: Actor, role: Role): boolean {
  if (hasRole(actor, role)) return true;
  reply.code(403).send({ error: "This action is not available to your role." });
  return false;
}

export async function requirePatient(request: FastifyRequest, reply: FastifyReply, db: Database, patientId: string) {
  const actor = await requireActor(request, reply, db);
  if (!actor) return null;
  const patient = await db.patient.findUnique({
    where: { clinicId_id: { clinicId: actor.clinicId, id: patientId } },
    include: { assignments: { select: { userId: true } } },
  });
  if (!patient || !canAccessPatient(actor, {
    id: patient.id,
    clinicId: patient.clinicId,
    assignedUserIds: patient.assignments.map(assignment => assignment.userId),
  })) {
    reply.code(404).send({ error: "Patient not found." });
    return null;
  }
  return { actor, patient };
}

interface AuditDetails {
  patientId?: string;
  action: string;
  subjectId: string;
  detail?: object;
  role?: Role;
}

export async function audit(db: Pick<Database, "auditEvent">, actor: Actor, details: AuditDetails) {
  return db.auditEvent.create({
    data: {
      clinicId: actor.clinicId,
      patientId: details.patientId,
      actorUserId: actor.userId,
      actorRole: details.role ?? actor.roles.join(","),
      action: details.action,
      subjectId: details.subjectId,
      detailJson: details.detail === undefined ? undefined : JSON.stringify(details.detail),
    },
  });
}
