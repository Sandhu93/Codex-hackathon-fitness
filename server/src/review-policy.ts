import type { FlagPolicyBody, ReportPlaintext } from "../../shared/src/index.ts";

export type ReviewFlag =
  | { type: "report_overdue"; daysSinceReportOrEnrollment: number }
  | { type: "pain_increase"; increase: number }
  | { type: "high_pain"; rating: number }
  | { type: "stop_pressed" }
  | { type: "swelling_reported" }
  | { type: "safety_answer_yes" }
  | { type: "low_pulse_only_ratio"; ratioBps: number };

interface FlagInput {
  rules: Readonly<FlagPolicyBody>;
  latestReport: Readonly<Pick<ReportPlaintext, "pain_before" | "pain_after" | "stop_reason" | "swelling" | "safety_check">> & {
    button_events: Readonly<ReportPlaintext["button_events"]>;
    weekly_pull_tests: Readonly<ReportPlaintext["weekly_pull_tests"]>;
  } | null;
  lastReportReceivedAt: Date | null;
  enrolledAt: Date;
  now: Date;
}

const day = 86_400_000;

export function evaluateReviewFlags(input: FlagInput): ReviewFlag[] {
  const { rules, latestReport, lastReportReceivedAt, enrolledAt, now } = input;
  const flags: ReviewFlag[] = [];
  const age = Math.floor((now.getTime() - (lastReportReceivedAt ?? enrolledAt).getTime()) / day);
  if (age >= rules.noReportDays) flags.push({ type: "report_overdue", daysSinceReportOrEnrollment: age });
  if (!latestReport) return flags;

  const { pain_before: before, pain_after: after } = latestReport;
  if (before && after && after.rating - before.rating >= rules.painIncrease) {
    flags.push({ type: "pain_increase", increase: after.rating - before.rating });
  }

  const ratings = [
    before?.rating ?? -1,
    after?.rating ?? -1,
    ...latestReport.button_events.flatMap(({ pain_rating }) => typeof pain_rating === "number" ? [pain_rating] : []),
  ];
  const maximumPain = ratings.reduce((maximum, rating) => Math.max(maximum, rating), -1);
  if (maximumPain > rules.highPain) flags.push({ type: "high_pain", rating: maximumPain });

  if (rules.flagStop && (
    latestReport.stop_reason === "patient_stop" ||
    latestReport.stop_reason === "unit_button" ||
    latestReport.button_events.some(({ kind }) => kind === "stop")
  )) flags.push({ type: "stop_pressed" });

  if (rules.flagSwelling && latestReport.swelling?.answer === "yes") flags.push({ type: "swelling_reported" });
  if (rules.flagSafety && latestReport.safety_check?.answers.some(({ answer }) => answer === "yes")) {
    flags.push({ type: "safety_answer_yes" });
  }

  const latestComparableTest = latestReport.weekly_pull_tests
    .filter(test => test.status === "completed" && test.pulse_only !== null && test.other_leg_kg !== null && test.other_leg_kg > 0)
    .reduce<(typeof latestReport.weekly_pull_tests)[number] | null>(
      (latest, test) => !latest || test.offset_ms > latest.offset_ms ? test : latest, null,
    );
  if (latestComparableTest?.pulse_only && latestComparableTest.other_leg_kg !== null) {
    const ratioBps = 10_000 * latestComparableTest.pulse_only.kg / latestComparableTest.other_leg_kg;
    if (ratioBps < rules.minPulseRatioBps) {
      flags.push({ type: "low_pulse_only_ratio", ratioBps: Math.round(ratioBps) });
    }
  }
  return flags;
}
