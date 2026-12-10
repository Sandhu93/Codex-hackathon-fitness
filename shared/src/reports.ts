import type { ChannelId, Channels } from './schema.ts';
import {
  booleanValue, channelIdSchema, channelPair, enumeration, flexionCentidegrees, hash,
  integer, isoDateTime, keyId, level, list, nullable, nullValue, number, object, patientCode,
  positiveUint32, string, uint32, uuid,
} from './schema.ts';

const appointmentModes = ['valid_plan', 'expired_plan_lifts_only_grace'] as const;
const statuses = ['completed', 'stopped', 'interrupted', 'aborted'] as const;
const stopReasons = [
  'patient_stop', 'unit_button', 'knee_pain', 'pad_loss', 'transport_loss', 'disconnect',
  'app_navigation', 'app_background', 'app_close', 'low_battery', 'stale_channel',
  'watchdog', 'configuration_fault',
] as const;
const answers = ['yes', 'no', 'not_sure'] as const;
const outputKinds = ['training', 'strength_check', 'pull_test_contraction'] as const;
const qualityStates = ['usable', 'poor', 'unavailable'] as const;
const padContactStates = ['contact', 'lost', 'unknown'] as const;
const buttonKinds = ['pain', 'stop'] as const;
const sensorChannels = ['thigh', 'shin', 'pad', 'unit_status', 'button', 'heart', 'link'] as const;

export type OutputKind = typeof outputKinds[number];
export type StopReason = typeof stopReasons[number];
export type ReportStatus = typeof statuses[number];
export type Quality = typeof qualityStates[number];

export interface ReportEnvelope {
  format: 'aclr';
  version: 1;
  recipient_kid: string;
  ciphertext: string;
}

export const reportEnvelopeSchema = object({
  format: { const: 'aclr' },
  version: { const: 1 },
  recipient_kid: keyId,
  ciphertext: string(64, 13_981_016, '^[A-Za-z0-9_-]+$'),
});

export interface ReportParams { patientId: string; reportId: string }
export interface ReportConflictParams extends ReportParams { conflictId: string }
export const reportParamsSchema = object({ patientId: uuid, reportId: uuid });
export const reportConflictParamsSchema = object({ patientId: uuid, reportId: uuid, conflictId: uuid });

type Offset = { offset_ms: number };
type TimedAnswer = Offset & { answer: typeof answers[number] };
type PainSample = Offset & { rating: number };
type MotionSample = Offset & { angle_centidegrees: number | null };
type ReportCurrent = Channels<number | null>;

export interface ContractionEvent {
  event_id: string;
  kind: OutputKind;
  level: number;
  current_ua: ReportCurrent;
  start_offset_ms: number;
  end_offset_ms: number;
  held: boolean;
  stop_reason: StopReason | null;
}

export interface PadEvent extends Offset {
  channel: ChannelId;
  pad?: number | null;
  contact: typeof padContactStates[number];
  reason?: string | null;
}

type HeartReading = Offset & (
  | { clip_attached: true; bpm: number | null; quality: Quality }
  | { clip_attached: false | null; bpm: null; quality: 'unavailable' }
);

interface RestingReadings {
  start_offset_ms: number;
  end_offset_ms: number;
  heart_rate_bpm: number | null;
  heart_rate_quality: Quality;
  rmssd_ms: number | null;
  hrv_quality: Quality;
}

interface SensorGap {
  channel: typeof sensorChannels[number];
  pad_channel?: ChannelId | null;
  start_offset_ms: number;
  end_offset_ms: number;
  reason: string;
  first_seq: number | null;
  last_seq: number | null;
  time_uncertain: boolean;
}

interface WeeklyPullBase extends Offset {
  test_id: string;
  operated_leg_kg: number | null;
  other_leg_kg: number | null;
}

export type WeeklyPullTest = WeeklyPullBase & (
  | { status: 'completed'; pulse_only: { event_id: string; level: number; current_ua: ReportCurrent; kg: number } | null }
  | { status: 'interrupted' | 'skipped'; pulse_only: null }
);

interface OverrideOrigin {
  base_plan_version: number;
  changed_at: string;
  authorization: 'physio_pin';
}

export type PhoneOverride = OverrideOrigin & (
  | { field: 'level_to_current_ua'; channel: ChannelId; level: number; old_value: number | null; new_value: number | null }
  | { field: 'contractions' | 'hold_ms' | 'rest_ms' | 'ramp_up_ms' | 'ramp_down_ms'; channel: null; old_value: number; new_value: number }
);

export interface ReportPlaintext {
  schema_version: 1;
  recipient_kid: string;
  session_id: string;
  patient_code: string;
  install_id: string;
  plan_version: number;
  plan_hash: string;
  limits_version: number;
  app_version: string;
  unit_version: string | null;
  simulated: boolean;
  start_at: string;
  end_at: string;
  time_zone: string;
  authorization_state: typeof appointmentModes[number];
  status: ReportStatus;
  stop_reason: StopReason | null;
  safety_check: { version: number; answers: (TimedAnswer & { code: string })[] } | null;
  swelling: TimedAnswer | null;
  contractions: ContractionEvent[];
  leg_lifts: {
    count: number | null;
    straight_knee_count: number | null;
    largest_sag_centidegrees: number | null;
    lifts: {
      start_offset_ms: number;
      end_offset_ms: number;
      straight_knee: boolean | null;
      largest_sag_centidegrees: number | null;
    }[];
  } | null;
  knee_angles: MotionSample[];
  pain_before: PainSample | null;
  pain_after: PainSample | null;
  button_events: (Offset & {
    event_id: string;
    kind: typeof buttonKinds[number];
    level: number | null;
    knee_angle_centidegrees: number | null;
    heart_rate_bpm: number | null;
    pain_rating?: number | null;
  })[];
  pad_events: PadEvent[];
  heart_rate_source?: 'finger_clip';
  heart_rate_samples: HeartReading[];
  resting_before: RestingReadings | null;
  resting_after: RestingReadings | null;
  sensor_gaps: SensorGap[];
  weekly_pull_tests: WeeklyPullTest[];
  phone_overrides: PhoneOverride[];
}

const eventId = string(1, 128, '^[A-Za-z0-9_.:-]+$');
const currentPair = channelPair(nullable(uint32));
const stopReason = nullable(enumeration(stopReasons));
const timed = { offset_ms: uint32 } as const;
const window = { start_offset_ms: uint32, end_offset_ms: uint32 } as const;
const painRating = integer(0, 10);
const weight = number(0, 1000);
const bpm = integer(1, 1000);
const quality = enumeration(qualityStates);
const pain = nullable(object({ ...timed, rating: painRating }));
const largestSag = nullable(integer(0, 18_000));

const contraction = object({
  event_id: eventId,
  kind: enumeration(outputKinds),
  level,
  current_ua: currentPair,
  ...window,
  held: booleanValue,
  stop_reason: stopReason,
});
const legLifts = nullable(object({
  count: nullable(uint32),
  straight_knee_count: nullable(uint32),
  largest_sag_centidegrees: largestSag,
  lifts: list(object({ ...window, straight_knee: nullable(booleanValue), largest_sag_centidegrees: largestSag }), 10_000),
}));
const padEvent = object({
  ...timed,
  channel: channelIdSchema,
  pad: nullable(integer(1, 255)),
  contact: enumeration(padContactStates),
  reason: nullable(string(1, 256)),
}, ['pad', 'reason']);
const heartReading = {
  oneOf: [
    object({ ...timed, clip_attached: { const: true }, bpm: nullable(bpm), quality }),
    object({
      ...timed,
      clip_attached: { anyOf: [{ const: false }, nullValue] },
      bpm: nullValue,
      quality: { const: 'unavailable' },
    }),
  ],
};
const resting = nullable(object({
  ...window,
  heart_rate_bpm: nullable(bpm),
  heart_rate_quality: quality,
  rmssd_ms: nullable(number(0, 4_294_967_295)),
  hrv_quality: quality,
}));
const weeklyBase = {
  ...timed,
  test_id: eventId,
  operated_leg_kg: nullable(weight),
  other_leg_kg: nullable(weight),
} as const;
const weeklyPullTest = {
  oneOf: [
    object({
      ...weeklyBase,
      status: { const: 'completed' },
      pulse_only: nullable(object({ event_id: eventId, level, current_ua: currentPair, kg: weight })),
    }),
    object({
      ...weeklyBase,
      status: enumeration(['interrupted', 'skipped']),
      pulse_only: nullValue,
    }),
  ],
};
const overrideOrigin = {
  base_plan_version: positiveUint32,
  changed_at: isoDateTime,
  authorization: { const: 'physio_pin' },
} as const;
const phoneOverride = {
  oneOf: [
    object({
      ...overrideOrigin,
      field: { const: 'level_to_current_ua' },
      channel: channelIdSchema,
      level,
      old_value: nullable(positiveUint32),
      new_value: nullable(positiveUint32),
    }),
    object({
      ...overrideOrigin,
      field: enumeration(['contractions', 'hold_ms', 'rest_ms', 'ramp_up_ms', 'ramp_down_ms']),
      channel: nullValue,
      old_value: uint32,
      new_value: uint32,
    }),
  ],
};

export const reportPlaintextSchema = object({
  schema_version: { const: 1 },
  recipient_kid: keyId,
  session_id: uuid,
  patient_code: patientCode,
  install_id: uuid,
  plan_version: positiveUint32,
  plan_hash: hash,
  limits_version: positiveUint32,
  app_version: string(1, 64),
  unit_version: nullable(string(1, 64)),
  simulated: booleanValue,
  start_at: isoDateTime,
  end_at: isoDateTime,
  time_zone: string(1, 128, '^[A-Za-z0-9_+-]+(?:/[A-Za-z0-9_+-]+)*$'),
  authorization_state: enumeration(appointmentModes),
  status: enumeration(statuses),
  stop_reason: stopReason,
  safety_check: nullable(object({
    version: positiveUint32,
    answers: list(object({ ...timed, code: string(1, 64), answer: enumeration(answers) }), 100),
  })),
  swelling: nullable(object({ ...timed, answer: enumeration(answers) })),
  contractions: list(contraction, 10_000),
  leg_lifts: legLifts,
  knee_angles: list(object({ ...timed, angle_centidegrees: nullable(flexionCentidegrees) }), 200_000),
  pain_before: pain,
  pain_after: pain,
  button_events: list(object({
    ...timed,
    event_id: eventId,
    kind: enumeration(buttonKinds),
    level: nullable(level),
    knee_angle_centidegrees: nullable(flexionCentidegrees),
    heart_rate_bpm: nullable(bpm),
    pain_rating: nullable(painRating),
  }, ['pain_rating']), 10_000),
  pad_events: list(padEvent, 10_000),
  heart_rate_source: { const: 'finger_clip' },
  heart_rate_samples: list(heartReading, 200_000),
  resting_before: resting,
  resting_after: resting,
  sensor_gaps: list(object({
    ...window,
    channel: enumeration(sensorChannels),
    pad_channel: nullable(channelIdSchema),
    reason: string(1, 256),
    first_seq: nullable(uint32),
    last_seq: nullable(uint32),
    time_uncertain: booleanValue,
  }, ['pad_channel']), 20_000),
  weekly_pull_tests: list(weeklyPullTest, 1000),
  phone_overrides: list(phoneOverride, 1000),
}, ['heart_rate_source']);
