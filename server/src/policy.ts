import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export type Role = "doctor" | "physio";

export interface AuthenticatedActor {
  clinicId: string;
  userId: string;
  roles: readonly Role[];
}

export interface PatientScope {
  id: string;
  clinicId: string;
  assignedUserIds: readonly string[];
}

export function canAccessPatient(actor: AuthenticatedActor, patient: PatientScope): boolean {
  return actor.clinicId === patient.clinicId
    && actor.roles.length > 0
    && patient.assignedUserIds.includes(actor.userId);
}

export function hasRole(actor: AuthenticatedActor, role: Role): boolean {
  return actor.roles.includes(role);
}

export function hasClinicalRole(actor: AuthenticatedActor): boolean {
  return hasRole(actor, "doctor") || hasRole(actor, "physio");
}

export function asMicroamps(valueMa: number): number {
  const microamps = Math.round(valueMa * 1000);
  if (!Number.isFinite(valueMa) || valueMa < 0 || !Number.isSafeInteger(microamps)
    || Math.abs(valueMa * 1000 - microamps) > 1e-7 || microamps > 2_147_483_647) {
    throw new Error("Current must be a non-negative value with at most three decimal places in mA.");
  }
  return microamps;
}

interface LimitSafetyFields {
  stimulationAllowed: boolean;
  kneeBendDegrees: number;
  legLiftsAllowed: boolean;
  pullTestAllowed: boolean;
  pulseDuringLiftsAllowed: boolean;
  topLevel: number;
  maxCurrentChannelAUa: number;
  maxCurrentChannelBUa: number;
}

export function tightenedLimits(previous: LimitSafetyFields, next: LimitSafetyFields): boolean {
  return (previous.stimulationAllowed && !next.stimulationAllowed)
    || next.kneeBendDegrees !== previous.kneeBendDegrees
    || (previous.legLiftsAllowed && !next.legLiftsAllowed)
    || (previous.pullTestAllowed && !next.pullTestAllowed)
    || (previous.pulseDuringLiftsAllowed && !next.pulseDuringLiftsAllowed)
    || next.topLevel < previous.topLevel
    || next.maxCurrentChannelAUa < previous.maxCurrentChannelAUa
    || next.maxCurrentChannelBUa < previous.maxCurrentChannelBUa;
}

const scryptOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const dummySalt = Buffer.alloc(16);

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, scryptOptions);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string | undefined): boolean {
  const match = /^scrypt:([0-9a-f]{32}):([0-9a-f]{128})$/.exec(stored ?? "");
  const salt = match ? Buffer.from(match[1], "hex") : dummySalt;
  const actual = scryptSync(password, salt, 64, scryptOptions);
  const expected = match ? Buffer.from(match[2], "hex") : Buffer.alloc(64);
  return timingSafeEqual(actual, expected) && match !== null;
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionToken(): string {
  return randomBytes(32).toString("base64url");
}
