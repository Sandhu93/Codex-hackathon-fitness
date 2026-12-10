import assert from "node:assert/strict";
import { test } from "node:test";
import "./simulator.js";

const demo = globalThis.AclDemo;

function fixture() {
  const clinic = demo.clinicSeed();
  const run = demo.newRun();
  run.painBefore = 0;
  return { clinic, run };
}

test("checks doctor ceilings for each channel before any future output", () => {
  const { clinic, run } = fixture();
  clinic.limits.B = 30;
  assert.match(demo.start(run, clinic, 1000), /Channel B/);
  assert.deepEqual(demo.output(run), { A: 0, B: 0 });
});

for (const channel of ["A", "B"]) {
  test(`losing pad ${channel} stops both and requires a level 1 restart`, () => {
    const { clinic, run } = fixture();
    assert.equal(demo.start(run, clinic, 1000), "");
    assert.ok(demo.output(run).A > 0 && demo.output(run).B > 0);
    demo.togglePad(run, channel, 1100);
    assert.deepEqual(demo.output(run), { A: 0, B: 0 });
    assert.equal(run.phase, "stopped");
    assert.equal(run.events.at(-1).channel, channel);
    assert.match(demo.start(run, clinic, 1200), /Restore/);
    demo.togglePad(run, channel, 1300);
    assert.deepEqual(demo.output(run), { A: 0, B: 0 });
    assert.equal(demo.start(run, clinic, 1400), "");
    assert.equal(run.level, 1);
  });
}

test("clip removal preserves output and the report stores unavailable heart rate", () => {
  const { clinic, run } = fixture();
  clinic.plan.repetitions = 1;
  demo.start(run, clinic, 1000);
  demo.toggleClip(run, 1050);
  assert.equal(run.phase, "squeeze");
  demo.tick(run, 3000);
  assert.equal(run.phase, "finished");
  assert.deepEqual(demo.output(run), { A: 0, B: 0 });
  assert.match(demo.save(run, clinic, 3010), /finishing pain/);
  run.painAfter = 2;
  assert.equal(demo.save(run, clinic, 3020), "");
  assert.equal(clinic.sessions[0].simulated, true);
  assert.equal(clinic.sessions[0].repetitions[0].heart, null);
  assert.equal(clinic.sessions[0].painBefore, 0);
  assert.equal(clinic.sessions[0].painAfter, 2);
  assert.equal(clinic.sessions[0].status, "Completed");
});

test("disconnect prevents resume until explicit reconnect and start", () => {
  const { clinic, run } = fixture();
  demo.start(run, clinic, 1000);
  demo.toggleLink(run, 1100);
  assert.deepEqual(demo.output(run), { A: 0, B: 0 });
  assert.match(demo.start(run, clinic, 1200), /Reconnect/);
  demo.toggleLink(run, 1300);
  assert.equal(run.phase, "stopped");
  assert.equal(demo.start(run, clinic, 1400), "");
  assert.equal(run.level, 1);
});

test("rest is zero output and explicit stop can save the completed subset", () => {
  const { clinic, run } = fixture();
  demo.start(run, clinic, 1000);
  demo.tick(run, 3100);
  assert.equal(run.phase, "rest");
  assert.deepEqual(demo.output(run), { A: 0, B: 0 });
  demo.stop(run, 3200, "Patient pressed Stop.");
  run.painAfter = 3;
  assert.equal(demo.save(run, clinic, 3300), "");
  assert.equal(clinic.sessions[0].status, "Ended early");
  assert.equal(clinic.sessions[0].repetitions.length, 1);
  assert.match(demo.save(run, clinic, 3400), /End the session/);
});
