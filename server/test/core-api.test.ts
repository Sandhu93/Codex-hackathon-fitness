import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import type { DomainCrypto } from "../src/crypto.ts";
import { openDatabase } from "../src/db.ts";
import { hashPassword } from "../src/policy.ts";

const password = "api-fixture-password";
const limits = {
  stimulationAllowed: true, kneeBendDegrees: 60, legLiftsAllowed: true, pullTestAllowed: true,
  pulseDuringLiftsAllowed: false, topLevel: 8, maxCurrentChannelAMa: 60.123, maxCurrentChannelBMa: 52.5,
};

async function signIn(app: FastifyInstance, username: string) {
  const result = await app.inject({
    method: "POST", url: "/api/v1/auth/login", payload: { username, password, clinicCode: "CLINIC-1" },
  });
  assert.equal(result.statusCode, 200, result.body);
  const header = result.headers["set-cookie"];
  assert.equal(typeof header, "string");
  assert.match(String(header), /HttpOnly; SameSite=Strict/);
  return { cookie: String(header).split(";")[0] };
}

test("Fastify parties are isolated by clinic, patient assignment, and clinician role", async () => {
  const folder = await mkdtemp(join(tmpdir(), "acl-api-"));
  const dbPath = join(folder, "schema.db");
  const sql = new DatabaseSync(dbPath);
  try {
    const migrations = new URL("../prisma/migrations/", import.meta.url);
    const folders = (await readdir(migrations, { withFileTypes: true })).filter(entry => entry.isDirectory());
    for (const name of folders.map(entry => entry.name).sort()) {
      sql.exec(await readFile(new URL(`${name}/migration.sql`, migrations), "utf8"));
    }
  } finally {
    sql.close();
  }
  const db = openDatabase(`file:${dbPath.replaceAll("\\", "/")}`);
  const passwordHash = hashPassword(password);
  let app: FastifyInstance | undefined;
  try {
    await db.clinic.createMany({ data: [
      { id: "clinic-1", code: "CLINIC-1", name: "Clinic one" },
      { id: "clinic-2", code: "CLINIC-2", name: "Clinic two" },
    ] });
    await db.user.createMany({ data: [
      { id: "doctor", username: "doctor-1", displayName: "Doctor", passwordHash },
      { id: "physio", username: "physio-1", displayName: "Physio", passwordHash },
    ] });
    await db.membership.createMany({ data: [
      { clinicId: "clinic-1", userId: "doctor", doctor: true },
      { clinicId: "clinic-1", userId: "physio", physio: true },
    ] });
    const rootPatient = "f09dbb32-8dc6-4e5a-bef2-91bb44e14fad";
    const unassigned = "358b695d-bea4-41f7-bd0c-628bbe09ca14";
    const otherClinic = "8759c2c4-3d92-475b-a3ae-fccaab6caa79";
    await db.patient.createMany({ data: [
      { id: rootPatient, clinicId: "clinic-1", code: "ACL-024" },
      { id: unassigned, clinicId: "clinic-1", code: "ACL-031" },
      { id: otherClinic, clinicId: "clinic-2", code: "ACL-024" },
    ] });
    await db.assignment.createMany({ data: [
      { clinicId: "clinic-1", patientId: rootPatient, userId: "doctor" },
      { clinicId: "clinic-1", patientId: rootPatient, userId: "physio" },
    ] });
    app = await buildApp({ db, crypto: {} as DomainCrypto });
    const doctor = await signIn(app, "doctor-1");
    const physio = await signIn(app, "physio-1");
    const rootPath = `/api/v1/patients/${rootPatient}`;

    const rejected = await app.inject({ method: "PUT", url: `${rootPath}/limits`, headers: physio, payload: limits });
    assert.equal(rejected.statusCode, 403, rejected.body);
    const saved = await app.inject({ method: "PUT", url: `${rootPath}/limits`, headers: doctor, payload: limits });
    assert.equal(saved.statusCode, 201, saved.body);
    assert.equal(saved.json().limits.maxCurrentChannelAMa, 60.123);
    assert.equal(saved.json().limits.maxCurrentChannelBMa, 52.5);
    assert.equal((await db.limitRevision.findFirstOrThrow()).maxCurrentChannelAUa, 60_123);
    assert.equal(await db.auditEvent.count({ where: { action: "limits.updated" } }), 1);

    for (const hidden of [unassigned, otherClinic]) {
      const notFound = await app.inject({ method: "GET", url: `/api/v1/patients/${hidden}`, headers: doctor });
      assert.equal(notFound.statusCode, 404, notFound.body);
    }
    const listing = await app.inject({ method: "GET", url: "/api/v1/patients", headers: doctor });
    assert.deepEqual(listing.json().patients.map((patient: { id: string }) => patient.id), [rootPatient]);

    const consent = await app.inject({
      method: "POST", url: `${rootPath}/consent`, headers: physio,
      payload: { giver: "patient", ageBand: "adult", noticeVersion: "1", language: "en", method: "written",
        consentedAt: "2026-01-01T00:00:00.000Z" },
    });
    assert.equal(consent.statusCode, 201, consent.body);
    assert.equal(consent.json().consent.recordedByUserId, "physio");
    const withdraw = await app.inject({ method: "POST", url: `${rootPath}/consent/withdraw`, headers: doctor });
    assert.equal(withdraw.statusCode, 204, withdraw.body);
    assert.equal(await db.consentRecord.count({ where: { withdrawnAt: null } }), 0);
    const logout = await app.inject({ method: "POST", url: "/api/v1/auth/logout", headers: doctor });
    assert.equal(logout.statusCode, 204);
    assert.equal((await app.inject({ method: "GET", url: "/api/v1/me", headers: doctor })).statusCode, 401);
  } finally {
    await app?.close();
    await db.$disconnect();
    for (const suffix of ["", "-wal", "-shm", "-journal"]) await rm(dbPath + suffix, { force: true });
    await rmdir(folder);
  }
});
