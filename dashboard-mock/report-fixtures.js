(() => {
  "use strict";

  const demoPlan = { timing: "demo", target: 10, rampUpMs: 1000, holdMs: 2000, rampDownMs: 1000, restMs: 3000 };
  const squeeze = (index, level, completed = true) => ({
    atMs: 15000 + index * 7000, endMs: 15000 + index * 7000 + (completed ? 4000 : 1400), level, completed,
  });
  function fixture(id, patientCode, startedAt, durationMs, details) {
    return {
      report: {
        format: "acl-rehab-mock-session", version: 1, simulated: true, id, patientCode, startedAt, durationMs,
        endedAt: new Date(Date.parse(startedAt) + durationMs).toISOString(),
        appVersion: "1.0.4-demo", timeZone: "Asia/Kolkata", plan: demoPlan, resting: { before: 72, after: null },
        swelling: false, ...details,
      },
      sample: true,
    };
  }

  globalThis.AclReportExamples = [
    fixture("example-recent-024", "ACL-024", "2026-12-11T02:15:00Z", 62000, {
      status: "stopped", phoneTiltCycles: null, pain: { before: 2, after: null, atStop: 6 },
      squeezes: [squeeze(0, 4), squeeze(1, 4), squeeze(2, 5), squeeze(3, 5, false)],
      heartSamples: Array.from({ length: 38 }, (_, index) => ({
        atMs: (index + 5) * 1000, bpm: index >= 13 && index <= 18 ? null : 72 + (index % 9),
      })),
      events: [
        { atMs: 18000, kind: "clip_off", channel: null }, { atMs: 24000, kind: "clip_on", channel: null },
        { atMs: 37400, kind: "patient_stop", channel: null }, { atMs: 39100, kind: "knee_pain", channel: null },
      ],
    }),
    fixture("example-earlier-024", "ACL-024", "2026-12-09T02:15:00Z", 122000, {
      status: "completed", phoneTiltCycles: 8, pain: { before: 2, after: 3, atStop: null },
      squeezes: Array.from({ length: 10 }, (_, index) => squeeze(index, index < 3 ? 4 : 5)),
      heartSamples: [], resting: { before: null, after: null }, events: [{ atMs: 93000, kind: "tilt_demo_started", channel: null }],
    }),
  ];
})();
