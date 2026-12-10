import type { ChannelId, PlanCreateBody, Range } from '@acl-rehab/shared';

interface PlanLimits {
  stimulationAllowed: boolean;
  kneeBendDegrees: number;
  legLiftsAllowed: boolean;
  pullTestAllowed: boolean;
  pulseDuringLiftsAllowed: boolean;
  topLevel: number;
  maxCurrentChannelAUa: number;
  maxCurrentChannelBUa: number;
}

export const simulatorCaps = {
  currentUa: 100_000,
  maxOutputMs: 20_000,
  restMs: 12_000,
  contractions: 20,
};

const channelIds = ['A', 'B'] as const;

export function channelCeiling(limits: PlanLimits, id: ChannelId): number {
  const doctorMax = id === 'A' ? limits.maxCurrentChannelAUa : limits.maxCurrentChannelBUa;
  return Math.min(doctorMax, simulatorCaps.currentUa);
}

function validRange(range: Range | undefined): boolean {
  return !range || range[0] <= range[1];
}

function validateCurrentTable(table: PlanCreateBody['channels']['A']['level_to_current_ua'], maxLevel: number, maxCurrent: number) {
  let previous = 0;
  let cap = 0;
  for (const [index, current] of table.entries()) {
    if (current === null) continue;
    if (index >= maxLevel || current > maxCurrent) return 'Level table exceeds its current or level limit';
    if (index !== cap || current < previous) return 'Enabled levels must be consecutive and non-decreasing';
    cap += 1;
    previous = current;
  }
  return cap;
}

export function planViolation(plan: PlanCreateBody, limits: PlanLimits): string | undefined {
  const activeCaps: number[] = [];
  for (const id of channelIds) {
    const channel = plan.channels[id];
    const ceiling = channelCeiling(limits, id);
    const result = validateCurrentTable(channel.level_to_current_ua, limits.topLevel, ceiling);
    if (typeof result === 'string') return `Channel ${id}: ${result}`;
    if (channel.enabled) {
      if (!channel.muscle_label.trim() || result === 0) return `Channel ${id} needs a muscle label and usable levels`;
      activeCaps.push(result);
    }
    const range = plan.override_ranges?.channels?.[id]?.level_to_current_ua;
    if (!validRange(range) || (range && (range[0] < 1 || range[1] > ceiling))) {
      return `Channel ${id}: current override exceeds its limits`;
    }
  }
  const stimulates = activeCaps.length > 0;
  if (stimulates && !limits.stimulationAllowed) return 'The doctor has disabled stimulation';
  if (stimulates && activeCaps.some((cap) => cap !== activeCaps[0])) return 'Enabled channels must support the same shared levels';
  if (stimulates && plan.knee_bend_degrees !== limits.kneeBendDegrees) return 'Knee position differs from the doctor limit';
  if ((plan.contractions > 0) !== stimulates) return 'Set training contractions only if a channel is enabled';
  if (plan.leg_lifts > 0 && !limits.legLiftsAllowed) return 'The doctor has disabled leg lifts';
  if (plan.pull_test_allowed && !limits.pullTestAllowed) return 'The doctor has disabled the pull test';
  if (plan.mode === 'move_with_it') {
    if (!limits.pulseDuringLiftsAllowed || !stimulates || plan.leg_lifts === 0 || plan.goal_angle_degrees == null) {
      return 'Move with it requires doctor permission, a goal angle, stimulation and leg lifts';
    }
  }
  if (plan.mode === 'wake_up' && plan.goal_angle_degrees != null) return 'Wake up does not use a movement angle';
  if (plan.contractions > simulatorCaps.contractions) return 'Training contractions exceed the simulator limit';

  const minimumRest = Math.max(simulatorCaps.restMs, plan.min_rest_ms ?? 0);
  const maximumOutput = Math.min(simulatorCaps.maxOutputMs, plan.max_output_ms ?? simulatorCaps.maxOutputMs);
  const output = plan.ramp_up_ms + plan.hold_ms + plan.ramp_down_ms;
  if (plan.max_output_ms !== undefined && plan.max_output_ms > simulatorCaps.maxOutputMs) {
    return 'A signed plan can only tighten the simulator maximum output time';
  }
  if (plan.min_rest_ms !== undefined && plan.min_rest_ms < simulatorCaps.restMs) {
    return 'A signed plan can only tighten the simulator minimum rest time';
  }
  if (stimulates && (plan.rest_ms < minimumRest || output > maximumOutput)) {
    return 'Timing exceeds the permitted output or rest limit';
  }
  const ranges = plan.override_ranges;
  if (ranges) {
    const decreasing = ['contractions', 'hold_ms'] as const;
    for (const field of decreasing) {
      const range = ranges[field];
      if (!validRange(range) || (range && (range[1] > plan[field] || (field === 'hold_ms' && range[0] === 0)))) {
        return `Invalid signed override range for ${field}`;
      }
    }
    const increasing = ['rest_ms', 'ramp_up_ms', 'ramp_down_ms'] as const;
    for (const field of increasing) {
      const range = ranges[field];
      if (!validRange(range) || (range && range[0] < plan[field])) return `Invalid signed override range for ${field}`;
      if (field !== 'rest_ms' && range && output - plan[field] + range[1] > maximumOutput) {
        return `Override range for ${field} exceeds the continuous output limit`;
      }
    }
  }
}
