import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { AeadId, CipherSuite, KdfId, KemId } from 'hpke-js';
import type { PlanCodeClaims, PlanCreateBody, ReportEnvelope, ReportPlaintext } from '@acl-rehab/shared';
import { buildApp } from '../src/app.ts';
import { canonicalJson, createDomainCrypto, PLAN_QR_MAX_BYTES } from '../src/crypto.ts';
import { openDatabase } from '../src/db.ts';
import { seedDevelopment } from '../src/seed.ts';

const password = 'domain-fixture-password';

async function clinicLogin(app: FastifyInstance, username: string) {
  const response = await app.inject({
    method: 'POST', url: '/api/v1/auth/login',
    payload: { username, password, clinicCode: 'ACL-DEMO' },
  });
  assert.equal(response.statusCode, 200, response.body);
  return { cookie: String(response.headers['set-cookie']).split(';')[0] };
}

test('two-channel QR and encrypted report workflow', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'acl-domain-'));
  const path = join(folder, 'domain.db');
  const local = new DatabaseSync(path);
  try {
    const migrations = new URL('../prisma/migrations/', import.meta.url);
    const entries = await readdir(migrations, { withFileTypes: true });
    for (const name of entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
      local.exec(await readFile(new URL(name + '/migration.sql', migrations), 'utf8'));
    }
  } finally {
    local.close();
  }
  const db = openDatabase('file:' + path.replaceAll('\\', '/'));
  let app: FastifyInstance | undefined;
  t.after(async () => {
    await app?.close();
    await db.$disconnect();
    for (const suffix of ['', '-wal', '-shm', '-journal']) await rm(path + suffix, { force: true });
    await rmdir(folder);
  });

  const seeded = await seedDevelopment(db, password);
  const signing = generateKeyPairSync('ed25519');
  const recipient = generateKeyPairSync('x25519');
  const crypto = await createDomainCrypto({
    PLAN_SIGNING_PRIVATE_KEY_PEM: signing.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    REPORT_RECIPIENT_PRIVATE_KEY_PEM: recipient.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    PLAN_SIGNING_KEY_ID: 'plan-fixture',
    REPORT_RECIPIENT_KEY_ID: 'report-fixture',
  });
  const suite = new CipherSuite({
    kem: KemId.DhkemX25519HkdfSha256, kdf: KdfId.HkdfSha256, aead: AeadId.Aes256Gcm,
  });
  const pub = await suite.kem.importKey('jwk', recipient.publicKey.export({ format: 'jwk' }) as JsonWebKey);
  async function envelope(report: ReportPlaintext): Promise<ReportEnvelope> {
    const { enc, ct } = await suite.seal({ recipientPublicKey: pub }, Buffer.from(canonicalJson(report)));
    return { format: 'aclr', version: 1, recipient_kid: crypto.recipientKeyId,
      ciphertext: Buffer.concat([Buffer.from(enc), Buffer.from(ct)]).toString('base64url') };
  }

  app = await buildApp({ db, crypto });
  const doctor = await clinicLogin(app, seeded.doctorUsername);
  const physio = await clinicLogin(app, seeded.physioUsername);
  const patient = await db.patient.findFirstOrThrow({ where: { code: 'ACL-031' } });
  const scope = '/api/v1/patients/' + patient.id;
  const plan: PlanCreateBody = {
    mode: 'wake_up', knee_bend_degrees: 60, pulse_rate_hz: 75, pulse_width_us: 400,
    ramp_up_ms: 2000, hold_ms: 12_000, ramp_down_ms: 2000, rest_ms: 50_000, contractions: 10,
    days_per_week: 3, leg_lifts: 10, pull_test_allowed: true, weekly_strength_target_bps: 8000,
    channels: {
      A: { enabled: true, muscle_label: 'A sample', level_to_current_ua: [20_000,40_000,null,null,null,null,null,null,null,null] },
      B: { enabled: true, muscle_label: 'B sample', level_to_current_ua: [10_000,20_000,null,null,null,null,null,null,null,null] },
    },
  };
  async function request(
    method: 'GET' | 'POST' | 'PUT', suffix: string, headers: {cookie:string},
    status: number, payload?: object,
  ) {
    const response = await app!.inject({ method, url: scope + suffix, headers, payload });
    assert.equal(response.statusCode, status, response.body);
    return response.body ? response.json() : undefined;
  }

  await request('POST', '/plans', physio, 409, plan);
  const limits = {
    stimulationAllowed: true, kneeBendDegrees: 60, legLiftsAllowed: true, pullTestAllowed: true,
    pulseDuringLiftsAllowed: false, topLevel: 2, maxCurrentChannelAMa: 50, maxCurrentChannelBMa: 30,
  };
  await request('PUT', '/limits', doctor, 201, limits);
  await request('POST', '/plans', doctor, 403, plan);
  const invalid = structuredClone(plan);
  invalid.channels.B.level_to_current_ua[1] = 30_001;
  await request('POST', '/plans', physio, 422, invalid);
  const version1 = await request('POST', '/plans', physio, 201, plan);
  await request('POST', '/plans/1/code', physio, 409);
  await request('POST', '/plans/1/sign-off', physio, 403);
  const clinical = await request('POST', '/plans/1/sign-off', doctor, 200);
  assert.equal(clinical.contentHash, version1.planHash);
  await request('POST', '/plans/1/code', physio, 409);
  await request('POST', '/consent', physio, 201, {
    giver: 'patient', ageBand: 'adult', noticeVersion: '1', language: 'en',
    method: 'electronic', consentedAt: '2026-01-01T00:00:00.000Z',
  });
  const { code } = await request('POST', '/plans/1/code', physio, 200);
  assert.ok(code.length <= PLAN_QR_MAX_BYTES);
  const claims = await crypto.verifyPlan(code) as PlanCodeClaims;
  assert.deepEqual([claims.a, claims.p, claims.n, claims.h], [patient.clinicId, patient.code, 1, version1.planHash]);
  assert.deepEqual(claims.m.map(channel => channel[2][1]), [40_000, 20_000]);
  await assert.rejects(crypto.verifyPlan(code, { now: new Date(claims.e * 1000) }), /expired/);
  await assert.rejects(crypto.verifyPlan(code, { clinicId: randomUUID(), patientCode: patient.code }), /different patient/);
  await assert.rejects(crypto.verifyPlan(code, { minimumVersion: 2 }), /outdated/);
  const segments = code.split('.');
  segments[1] = Buffer.from('{"v":2}').toString('base64url');
  await assert.rejects(crypto.verifyPlan(segments.join('.')));

  const start = claims.i * 1000;
  const id = randomUUID();
  const session: ReportPlaintext = {
    schema_version: 1, recipient_kid: crypto.recipientKeyId, session_id: id, patient_code: patient.code,
    install_id: randomUUID(), plan_version: claims.n, plan_hash: claims.h, limits_version: claims.l[0],
    app_version: '0.1.0', unit_version: 'simulator', simulated: true,
    start_at: new Date(start).toISOString(), end_at: new Date(start + 30_000).toISOString(), time_zone: 'UTC',
    authorization_state: 'valid_plan', status: 'completed', stop_reason: null, safety_check: null, swelling: null,
    contractions: [], leg_lifts: null, knee_angles: [], pain_before: null, pain_after: null,
    button_events: [], pad_events: [], heart_rate_source: 'finger_clip', heart_rate_samples: [],
    resting_before: null, resting_after: null, sensor_gaps: [], weekly_pull_tests: [], phone_overrides: [],
  };
  const firstEnvelope = await envelope(session);
  const authenticated = await request('POST', '/reports', physio, 201, firstEnvelope);
  assert.equal(authenticated.outcome, 'accepted');
  const encryptedAgain = await envelope(session);
  assert.notEqual(encryptedAgain.ciphertext, firstEnvelope.ciphertext);
  const duplicate = await request('POST', '/reports', physio, 200, encryptedAgain);
  assert.equal(duplicate.reportId, authenticated.reportId);
  assert.equal(duplicate.outcome, 'duplicate');
  const tampered = Buffer.from(firstEnvelope.ciphertext, 'base64url');
  tampered[tampered.length - 1] ^= 1;
  await request('POST', '/reports', physio, 400, { ...firstEnvelope, ciphertext: tampered.toString('base64url') });
  const conflictEnvelope = await envelope({ ...session, pain_after: { offset_ms: 1000, rating: 3 } });
  const conflict = await request('POST', '/reports', physio, 409, conflictEnvelope);
  const comparison = await request('GET', '/reports/' + conflict.reportId + '/conflicts/' + conflict.conflictId, doctor, 200);
  assert.equal(comparison.saved.pain_after, null);
  assert.equal(comparison.candidate.pain_after.rating, 3);
  const freshInstall = await request('POST', '/reports', physio, 201,
    await envelope({ ...session, session_id: randomUUID(), install_id: randomUUID() }));
  assert.equal(freshInstall.newInstall, true);

  await request('PUT', '/limits', doctor, 201, { ...limits, maxCurrentChannelBMa: 19 });
  await request('POST', '/plans/1/code', physio, 422);
  const listed = await request('GET', '/plans', doctor, 200);
  assert.equal(listed.lastReportPlanVersion, 1);
  assert.equal(listed.phoneUpdateStatus, 'Phone not updated: contact the patient');
  plan.channels.B.level_to_current_ua[1] = 18_000;
  await request('POST', '/plans', physio, 201, plan);
  await request('POST', '/plans/2/code', physio, 200);
  const changed = await request('GET', '/plans', doctor, 200);
  assert.equal(changed.plans[0].reviewStatus, 'changed_since_sign_off');
  await request('POST', '/plans/2/review', doctor, 200);

  await request('POST', '/consent/withdraw', doctor, 204);
  await request('POST', '/reports', physio, 409, encryptedAgain);
  await request('POST', '/plans/2/code', doctor, 409);
});
