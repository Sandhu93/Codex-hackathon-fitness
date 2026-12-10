import assert from "node:assert/strict";
import test from "node:test";
import "./report-model.js";
import "./report-fixtures.js";

const { parse, merge, facts, heartSegments } = globalThis.AclReports;
const [stopped, completed] = globalThis.AclReportExamples.map(({ report }) => report);

test("session totals distinguish interrupted squeezes, true zero and missing data", () => {
  const entry = parse(JSON.stringify(stopped));
  assert.equal(facts(entry).count, 3);
  assert.equal(facts(entry).early, 1);
  assert.equal(facts(entry).top, 5);
  assert.ok(facts(entry).flags.includes("Stop pressed"));
  assert.ok(facts(entry).flags.includes("Reported pain above 5"));
  assert.equal(entry.pain.after, null);
  assert.equal(entry.phoneTiltCycles, null);
  assert.equal(facts(completed).count, 10);
  assert.equal(parse(JSON.stringify({ ...completed, phoneTiltCycles: 0 })).phoneTiltCycles, 0);
});

test("imports once and retains the existing report on conflicting content", () => {
  const original = merge([], stopped);
  assert.equal(original.outcome, "imported");
  assert.equal(merge(original.records, { pain: stopped.pain, ...stopped }).outcome, "duplicate");
  const conflicting = merge(original.records, { ...stopped, phoneTiltCycles: 0 });
  assert.equal(conflicting.outcome, "conflict");
  assert.equal(conflicting.records[0].report.phoneTiltCycles, null);
});

test("rejects other formats and reports with inconsistent timings or counts", () => {
  assert.throws(() => parse("Hi physio"), /not readable/);
  assert.throws(() => parse(JSON.stringify({ ...stopped, simulated: false })), /simulated JSON/);
  assert.throws(() => parse(JSON.stringify({ ...stopped, endedAt: stopped.startedAt })), /inconsistent/);
  assert.throws(() => parse(JSON.stringify({ ...stopped, status: "completed" })), /inconsistent/);
});

test("pulse charts break on a missing reading or a time gap", () => {
  const segments = heartSegments(stopped.heartSamples);
  assert.equal(segments.length, 2);
  assert.ok(segments[0].at(-1).atMs < segments[1][0].atMs);
  assert.deepEqual(heartSegments([{ atMs: 0, bpm: 72 }, { atMs: 7000, bpm: 75 }]).map((points) => points.length), [1, 1]);
});
