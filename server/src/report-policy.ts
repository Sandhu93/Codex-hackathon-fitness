import type { ContractionEvent, PlanCreateBody, ReportPlaintext } from '@acl-rehab/shared';
import { channelCeiling, planViolation } from './plan-policy.ts';

type PlanLimits = Parameters<typeof planViolation>[1];
const channelIds = ['A', 'B'] as const;

export class ReportValidationError extends Error {}

function reject(reason: string): never {
  throw new ReportValidationError(reason);
}

function checkOffsets(report: ReportPlaintext, duration: number): void {
  const timedGroups = [
    report.safety_check?.answers ?? [], report.swelling ? [report.swelling] : [],
    report.knee_angles, report.button_events, report.pad_events, report.heart_rate_samples,
    report.weekly_pull_tests, [report.pain_before, report.pain_after].filter(value => value !== null),
  ];
  for (const entries of timedGroups) {
    if (entries.some(entry => entry.offset_ms > duration)) reject('Report contains an event outside the session');
  }
  const windows = [
    report.contractions, report.sensor_gaps, report.leg_lifts?.lifts ?? [],
    [report.resting_before, report.resting_after].filter(value => value !== null),
  ];
  for (const entries of windows) {
    if (entries.some(entry => entry.start_offset_ms > entry.end_offset_ms || entry.end_offset_ms > duration)) {
      reject('Report contains an invalid time range');
    }
  }
}

function evaluateOverrides(report: ReportPlaintext, base: PlanCreateBody, limits: PlanLimits): PlanCreateBody {
  const effective = structuredClone(base);
  let previousTime = -Infinity;
  for (const override of report.phone_overrides) {
    const changedAt = Date.parse(override.changed_at);
    if (override.base_plan_version !== report.plan_version || !Number.isFinite(changedAt)
      || changedAt < previousTime || changedAt > Date.parse(report.start_at)) {
      reject('Report contains an invalid override history');
    }
    previousTime = changedAt;
    if (override.field === 'level_to_current_ua') {
      const range = base.override_ranges?.channels?.[override.channel]?.level_to_current_ua;
      const table = effective.channels[override.channel].level_to_current_ua;
      const index = override.level - 1;
      const threshold = channelCeiling(limits, override.channel);
      if (!range || override.level > limits.topLevel || table[index] !== override.old_value
        || (override.new_value !== null && (override.new_value < range[0] || override.new_value > Math.min(range[1], threshold)))) {
        reject(`An override for channel ${override.channel} exceeds the signed plan`);
      }
      table[index] = override.new_value;
      continue;
    }
    const field = override.field;
    const range = base.override_ranges?.[field];
    const decreasing = field === 'contractions' || field === 'hold_ms';
    if (!range || effective[field] !== override.old_value
      || override.new_value < range[0] || override.new_value > range[1]
      || (decreasing ? override.new_value > base[field] : override.new_value < base[field])) {
      reject('A timing override exceeds the signed plan');
    }
    effective[field] = override.new_value;
  }
  // Lowering the prescribed contractions to zero remains a valid omission of training.
  // The enabled channel tables can still be present for a separate allowed test.
  const policyPlan = effective.contractions === 0 && base.contractions > 0
    ? { ...effective, contractions: base.contractions }
    : effective;
  if (planViolation(policyPlan, limits)) reject('The report combines overrides outside the signed plan');
  return effective;
}

function containsOutput(event: ContractionEvent): boolean {
  return channelIds.some(id => (event.current_ua[id] ?? 0) > 0);
}

export function validateSessionReport(
  report: ReportPlaintext,
  issued: { issuedAt: Date, expiresAt: Date, liftsGraceUntil: Date },
  plan: PlanCreateBody,
  limits: PlanLimits,
): void {
  const start = Date.parse(report.start_at);
  const end = Date.parse(report.end_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) reject('Report session dates are invalid');
  try {
    new Intl.DateTimeFormat('en', { timeZone: report.time_zone });
  } catch {
    reject('Report has an invalid time zone');
  }
  const grace = report.authorization_state === 'expired_plan_lifts_only_grace';
  const hadOutput = report.contractions.some(containsOutput);
  if (start < issued.issuedAt.getTime()
    || (grace ? start < issued.expiresAt.getTime() || start >= issued.liftsGraceUntil.getTime() : start >= issued.expiresAt.getTime())) {
    reject('Session start is outside its plan authorization window');
  }
  if (grace && (!limits.legLiftsAllowed || plan.leg_lifts === 0 || hadOutput)) {
    reject('Expired plan permits only authorized leg lifts');
  }
  checkOffsets(report, end - start);
  const effective = evaluateOverrides(report, plan, limits);
  if (report.leg_lifts?.count != null && report.leg_lifts.count > 0 && (!limits.legLiftsAllowed || plan.leg_lifts === 0)) {
    reject('Leg lifts were not allowed by the plan');
  }
  if (report.leg_lifts?.count != null && report.leg_lifts.straight_knee_count != null
    && report.leg_lifts.straight_knee_count > report.leg_lifts.count) {
    reject('Straight-knee lift count exceeds the total');
  }

  const contractions = new Map<string, ContractionEvent>();
  let trainingCount = 0;
  for (const event of report.contractions) {
    if (contractions.has(event.event_id)) reject('Report repeats a contraction event ID');
    contractions.set(event.event_id, event);
    for (const id of channelIds) {
      const current = event.current_ua[id];
      if (current === null || current === 0) continue;
      const channel = effective.channels[id];
      if (!limits.stimulationAllowed || !channel.enabled || event.level > limits.topLevel
        || current > channelCeiling(limits, id) || current !== channel.level_to_current_ua[event.level - 1]) {
        reject(`Reported current for channel ${id} is outside the signed plan`);
      }
    }
    if (event.kind === 'training' && (event.held || containsOutput(event))) trainingCount += 1;
    if (event.kind === 'pull_test_contraction' && !effective.pull_test_allowed) reject('Pulse-only pull test was not allowed');
  }
  if (trainingCount > effective.contractions) reject('Report exceeds the prescribed training contraction count');

  const testIds = new Set<string>();
  for (const test of report.weekly_pull_tests) {
    if (testIds.has(test.test_id)) reject('Report repeats a weekly pull test ID');
    testIds.add(test.test_id);
    if (!limits.pullTestAllowed || !effective.pull_test_allowed) reject('Weekly pull tests were not allowed by the plan');
    if (!test.pulse_only) continue;
    const candidate = contractions.get(test.pulse_only.event_id);
    if (!candidate || candidate.kind !== 'pull_test_contraction' || !candidate.held || candidate.stop_reason !== null
      || !containsOutput(candidate) || candidate.level !== test.pulse_only.level
      || channelIds.some(id => candidate.current_ua[id] !== test.pulse_only?.current_ua[id])) {
      reject('Pulse-only reading must match a completed pull-test contraction');
    }
  }
}
