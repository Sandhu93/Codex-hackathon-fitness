import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultFlagPolicy } from "../../shared/src/review.ts";
import { evaluateReviewFlags } from "../src/review-policy.ts";

const start = new Date("2026-12-01T00:00:00Z");
const current = new Date("2026-12-08T00:00:00Z");
const empty = {
  pain_before: null,
  pain_after: null,
  button_events: [],
  stop_reason: null,
  swelling: null,
  safety_check: null,
  weekly_pull_tests: [],
} as const;

test("flags report age at the configured day and keeps missing readings missing", () => {
  assert.deepEqual(
    evaluateReviewFlags({
      rules: defaultFlagPolicy, latestReport: null, lastReportReceivedAt: null, enrolledAt: start, now: current,
    }),
    [{ type: "report_overdue", daysSinceReportOrEnrollment: 7 }],
  );
  assert.deepEqual(
    evaluateReviewFlags({
      rules: defaultFlagPolicy, latestReport: { ...empty }, lastReportReceivedAt: current, enrolledAt: start, now: current,
    }),
    [],
  );
});

test("checks the configured pain thresholds and self-reported stop, swelling and safety answers", () => {
  const flags = evaluateReviewFlags({
    rules: defaultFlagPolicy,
    latestReport: {
      ...empty,
      pain_before: { offset_ms: 0, rating: 4 },
      pain_after: { offset_ms: 3_000, rating: 6 },
      stop_reason: "unit_button",
      swelling: { offset_ms: 4_000, answer: "yes" },
      safety_check: { version: 1, answers: [{ offset_ms: 0, code: "example", answer: "yes" }] },
    },
    lastReportReceivedAt: current,
    enrolledAt: start,
    now: current,
  });
  assert.deepEqual(flags.map(({ type }) => type), [
    "pain_increase", "high_pain", "stop_pressed", "swelling_reported", "safety_answer_yes",
  ]);
});

test("compares an eligible pull-test recording to the other leg and skips unusable ratios", () => {
  const base = { test_id: "test-1", offset_ms: 4000, operated_leg_kg: 12 } as const;
  const measurement = { event_id: "event-1", level: 4, current_ua: { A: 20_000, B: 12_000 }, kg: 9 };
  const options = {
    rules: defaultFlagPolicy, lastReportReceivedAt: current, enrolledAt: start, now: current,
  };
  assert.deepEqual(evaluateReviewFlags({
    ...options,
    latestReport: { ...empty, weekly_pull_tests: [{ ...base, status: "completed", other_leg_kg: 20, pulse_only: measurement }] },
  }), [{ type: "low_pulse_only_ratio", ratioBps: 4_500 }]);
  assert.deepEqual(evaluateReviewFlags({
    ...options,
    latestReport: { ...empty, weekly_pull_tests: [{ ...base, status: "completed", other_leg_kg: null, pulse_only: measurement }] },
  }), []);
  assert.deepEqual(evaluateReviewFlags({
    ...options,
    latestReport: { ...empty, weekly_pull_tests: [{ ...base, status: "interrupted", other_leg_kg: 20, pulse_only: null }] },
  }), []);
});
