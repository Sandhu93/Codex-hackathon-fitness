import type { Channels } from './schema.ts';
import {
  booleanValue, channelPair, enumeration, hash, integer, keyId, kneeDegrees, level,
  list, nullable, object, patientCode, positiveUint32, string, tuple, uint32, uuid,
} from './schema.ts';

export const planModes = ['wake_up', 'move_with_it'] as const;
export type PlanMode = typeof planModes[number];
export type Range = [minimum: number, maximum: number];
export type CurrentTable = [
  number | null, number | null, number | null, number | null, number | null,
  number | null, number | null, number | null, number | null, number | null,
];

export interface PlanChannel {
  enabled: boolean;
  muscle_label: string;
  level_to_current_ua: CurrentTable;
}

type SharedOverrideField = 'contractions' | 'hold_ms' | 'rest_ms' | 'ramp_up_ms' | 'ramp_down_ms';
export type PlanOverrideRanges = Partial<Record<SharedOverrideField, Range>> & {
  channels?: Partial<Channels<{ level_to_current_ua: Range }>>;
};

export interface PlanCreateBody {
  mode: PlanMode;
  pulse_rate_hz: number;
  pulse_width_us: number;
  ramp_up_ms: number;
  hold_ms: number;
  ramp_down_ms: number;
  rest_ms: number;
  contractions: number;
  days_per_week: number;
  knee_bend_degrees: number;
  leg_lifts: number;
  pull_test_allowed?: boolean;
  goal_angle_degrees?: number | null;
  max_output_ms?: number;
  min_rest_ms?: number;
  channels: Channels<PlanChannel>;
  override_ranges?: PlanOverrideRanges;
  weekly_strength_target_bps: number;
}

const muscleLabel = string(0, 64);
const currentTable = list(nullable(positiveUint32), 10, 10);
const channel = object({
  enabled: booleanValue,
  muscle_label: muscleLabel,
  level_to_current_ua: currentTable,
});
const interval = tuple(uint32, uint32);
const strengthTarget = integer(0, 10_000);
const trainingCount = integer(0, 65_535);
const daysPerWeek = integer(1, 7);
const pulseSetting = integer(1, 65_535);
const channelOverride = object({ level_to_current_ua: interval });
const ranges = object({
  channels: object({ A: channelOverride, B: channelOverride }, ['A', 'B']),
  contractions: interval,
  hold_ms: interval,
  rest_ms: interval,
  ramp_up_ms: interval,
  ramp_down_ms: interval,
}, ['channels', 'contractions', 'hold_ms', 'rest_ms', 'ramp_up_ms', 'ramp_down_ms']);

export const planCreateSchema = object({
  mode: enumeration(planModes),
  pulse_rate_hz: pulseSetting,
  pulse_width_us: pulseSetting,
  ramp_up_ms: uint32,
  hold_ms: positiveUint32,
  ramp_down_ms: uint32,
  rest_ms: uint32,
  contractions: trainingCount,
  days_per_week: daysPerWeek,
  knee_bend_degrees: kneeDegrees,
  leg_lifts: trainingCount,
  pull_test_allowed: booleanValue,
  goal_angle_degrees: nullable(kneeDegrees),
  max_output_ms: positiveUint32,
  min_rest_ms: uint32,
  channels: channelPair(channel),
  override_ranges: ranges,
  weekly_strength_target_bps: strengthTarget,
}, ['pull_test_allowed', 'goal_angle_degrees', 'max_output_ms', 'min_rest_ms', 'override_ranges']);

export interface PlanParams { patientId: string; version: string }
export const planParamsSchema = object({ patientId: uuid, version: string(1, 10, '^[1-9][0-9]*$') });

type CompactChannel = [enabled: boolean, muscleLabel: string, currentsUa: CurrentTable];

export interface PlanCodeClaims {
  v: 1;
  a: string;
  p: string;
  n: number;
  i: number;
  e: number;
  g: number;
  l: [
    limitsVersion: number, stimulationAllowed: boolean, kneeBendDegrees: number,
    legLiftsAllowed: boolean, pullTestAllowed: boolean, pulseDuringLiftsAllowed: boolean,
    topLevel: number, maxCurrentChannelAUa: number, maxCurrentChannelBUa: number,
  ];
  t: [
    mode: 0 | 1, kneeBendDegrees: number, pulseRateHz: number, pulseWidthUs: number,
    rampUpMs: number, holdMs: number, rampDownMs: number, restMs: number,
    contractions: number, daysPerWeek: number, legLifts: number, goalAngleDegrees: number | null,
    maxOutputMs: number | null, minRestMs: number | null, pullTestAllowed: boolean,
  ];
  m: [channelA: CompactChannel, channelB: CompactChannel];
  r: {
    m?: [channelA: Range | null, channelB: Range | null];
    c?: Range;
    h?: Range;
    s?: Range;
    u?: Range;
    d?: Range;
  };
  w: number;
  h: string;
  k: string;
  s: true;
}

const compactChannel = tuple(booleanValue, muscleLabel, currentTable);
const unixSecond = integer(0, Number.MAX_SAFE_INTEGER);

export const planCodeClaimsSchema = object({
  v: { const: 1 },
  a: uuid,
  p: patientCode,
  n: positiveUint32,
  i: unixSecond,
  e: unixSecond,
  g: uint32,
  l: tuple(
    positiveUint32, booleanValue, kneeDegrees, booleanValue, booleanValue, booleanValue,
    level, uint32, uint32,
  ),
  t: tuple(
    integer(0, 1), kneeDegrees, pulseSetting, pulseSetting, uint32, positiveUint32,
    uint32, uint32, trainingCount, daysPerWeek, trainingCount, nullable(kneeDegrees),
    nullable(positiveUint32), nullable(uint32), booleanValue,
  ),
  m: tuple(compactChannel, compactChannel),
  r: object({
    m: tuple(nullable(interval), nullable(interval)),
    c: interval,
    h: interval,
    s: interval,
    u: interval,
    d: interval,
  }, ['m', 'c', 'h', 's', 'u', 'd']),
  w: strengthTarget,
  h: hash,
  k: keyId,
  s: { const: true },
});
