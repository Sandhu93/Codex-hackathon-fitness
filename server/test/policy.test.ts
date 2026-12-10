import assert from "node:assert/strict";
import { test } from "node:test";
import {
  asMicroamps, canAccessPatient, hasRole, hashPassword, hashSessionToken, sessionToken, tightenedLimits, verifyPassword,
} from "../src/policy.ts";

test("patients are accessible only to a clinical user assigned in their own clinic", () => {
  const clinician = { clinicId: "one", userId: "physio", roles: ["physio"] as const };
  const patient = { clinicId: "one", id: "patient", assignedUserIds: ["physio"] };
  assert.equal(canAccessPatient(clinician, patient), true);
  assert.equal(canAccessPatient(clinician, { ...patient, clinicId: "two" }), false);
  assert.equal(canAccessPatient(clinician, { ...patient, assignedUserIds: [] }), false);
  assert.equal(canAccessPatient({ ...clinician, roles: [] }, patient), false);
});

test("a physio does not inherit doctor permission while both roles grant each capability", () => {
  const actor = { clinicId: "one", userId: "user", roles: ["physio"] as const };
  assert.equal(hasRole(actor, "doctor"), false);
  assert.equal(hasRole(actor, "physio"), true);
  assert.equal(hasRole({ ...actor, roles: ["physio", "doctor"] }, "doctor"), true);
});

test("current precision and tightening are checked on each channel", () => {
  assert.equal(asMicroamps(62.123), 62123);
  assert.throws(() => asMicroamps(62.1234));
  assert.throws(() => asMicroamps(-0.01));
  const previous = {
    stimulationAllowed: true, kneeBendDegrees: 60, legLiftsAllowed: true, pullTestAllowed: true,
    pulseDuringLiftsAllowed: false, topLevel: 8, maxCurrentChannelAUa: 61_000, maxCurrentChannelBUa: 55_000,
  };
  assert.equal(tightenedLimits(previous, { ...previous, maxCurrentChannelBUa: 54_999 }), true);
  assert.equal(tightenedLimits(previous, { ...previous, maxCurrentChannelAUa: 61_001 }), false);
  assert.equal(tightenedLimits(previous, { ...previous, legLiftsAllowed: false }), true);
});

test("password and session verifiers keep plaintext out of persistence", () => {
  const password = "test-clinic-password";
  const verifier = hashPassword(password);
  assert.notEqual(verifier, hashPassword(password));
  assert.equal(verifyPassword(password, verifier), true);
  assert.equal(verifyPassword("wrong-password", verifier), false);
  assert.equal(verifyPassword(password, undefined), false);
  const token = sessionToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(hashSessionToken(token), token);
  assert.notEqual(token, sessionToken());
});
