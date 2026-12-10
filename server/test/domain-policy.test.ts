import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PlanCreateBody, ReportPlaintext } from '../../shared/src/index.ts';
import { planViolation } from '../src/plan-policy.ts';
import { validateSessionReport } from '../src/report-policy.ts';

const limits = {
  stimulationAllowed: true, kneeBendDegrees: 60, legLiftsAllowed: true, pullTestAllowed: true,
  pulseDuringLiftsAllowed: false, topLevel: 2, maxCurrentChannelAUa: 50_000, maxCurrentChannelBUa: 30_000,
};

function plan(): PlanCreateBody {
  return {
    mode: 'wake_up', knee_bend_degrees: 60, pulse_rate_hz: 75, pulse_width_us: 400,
    ramp_up_ms: 2000, hold_ms: 12_000, ramp_down_ms: 2000, rest_ms: 50_000,
    max_output_ms: 20_000, min_rest_ms: 12_000, contractions: 10, days_per_week: 3,
    leg_lifts: 10, pull_test_allowed: true, weekly_strength_target_bps: 8000,
    channels: {
      A: { enabled: true, muscle_label: 'Quadriceps', level_to_current_ua: [20_000, 40_000, null,null,null,null,null,null,null,null] },
      B: { enabled: true, muscle_label: 'Clinic label for B', level_to_current_ua: [12_000, 25_000, null,null,null,null,null,null,null,null] },
    },
    override_ranges: { channels: { B: { level_to_current_ua: [10_000, 30_000] } }, hold_ms: [5000, 12_000] },
  };
}

const issuance = {
  issuedAt: new Date('2026-12-11T02:30:00Z'),
  expiresAt: new Date('2026-12-25T02:30:00Z'),
  liftsGraceUntil: new Date('2027-01-08T02:30:00Z'),
};

function report(): ReportPlaintext {
  return {
    schema_version: 1, recipient_kid: 'fixture',
    session_id: 'e1cdfce6-7f69-4f4d-ae01-a60020d7e6b9',
    patient_code: 'ACL-024', install_id: '4c723507-764e-403c-abf3-30f2f1b77736',
    plan_version: 1, plan_hash: 'x'.repeat(43), limits_version: 1,
    app_version: '0.1.0', unit_version: 'simulator', simulated: true,
    start_at: '2026-12-11T10:00:00+05:30', end_at: '2026-12-11T10:01:00+05:30',
    time_zone: 'Asia/Kolkata', authorization_state: 'valid_plan',
    status: 'completed', stop_reason: null, safety_check: null, swelling: null,
    contractions: [{
      event_id: 'test-evt-001', kind: 'pull_test_contraction', level: 2, current_ua: { A: 40_000, B: 25_000 },
      start_offset_ms: 1000, end_offset_ms: 10_000, held: true, stop_reason: null,
    }],
    leg_lifts: null, knee_angles: [], pain_before: null, pain_after: null, button_events: [], pad_events: [],
    heart_rate_source: 'finger_clip',
    heart_rate_samples: [{ offset_ms: 2000, clip_attached: false, bpm: null, quality: 'unavailable' }],
    resting_before: null, resting_after: null, sensor_gaps: [],
    weekly_pull_tests: [{
      test_id: 'test-001', offset_ms: 15_000, operated_leg_kg: null, other_leg_kg: null, status: 'completed',
      pulse_only: { event_id: 'test-evt-001', level: 2, current_ua: { A: 40_000, B: 25_000 }, kg: 15.5 },
    }],
    phone_overrides: [],
  };
}

describe('two-channel plan policy', () => {
  it('accepts independent currents and arbitrary clinician labels within shared levels', () => {
    assert.equal(planViolation(plan(), limits), undefined);
  });

  it('rejects the plan when only channel B exceeds its own limit', () => {
    const candidate = plan();
    candidate.channels.B.level_to_current_ua[1] = 30_001;
    assert.match(planViolation(candidate, limits) ?? '', /Channel B/);
  });

  it('rejects divergent level caps and a timing override that makes the total exceed the unit cap', () => {
    const divergent = plan();
    divergent.channels.B.level_to_current_ua[1] = null;
    assert.match(planViolation(divergent, limits) ?? '', /same shared levels/);
    const unsafeRange = plan();
    unsafeRange.override_ranges = { ramp_up_ms: [2000, 6100] };
    assert.match(planViolation(unsafeRange, limits) ?? '', /continuous output/);
  });
});

describe('session report admission policy', () => {
  it('accepts a completed weekly pulse-only event without a training count or heart reading', () => {
    const candidate = report();
    const base = plan();
    base.override_ranges!.contractions = [0, 10];
    candidate.phone_overrides.push({
      base_plan_version: 1, changed_at: '2026-12-11T09:30:00+05:30', authorization: 'physio_pin',
      field: 'contractions', channel: null, old_value: 10, new_value: 0,
    });
    assert.doesNotThrow(() => validateSessionReport(candidate, issuance, base, limits));
  });

  it('rejects a saved pulse-only reading if its test contraction was interrupted', () => {
    const candidate = report();
    candidate.contractions[0].held = false;
    candidate.contractions[0].stop_reason = 'pad_loss';
    assert.throws(() => validateSessionReport(candidate, issuance, plan(), limits), /completed pull-test contraction/);
  });

  it('rejects stimulation in expired-plan grace without treating absent heart rate as zero', () => {
    const candidate = report();
    candidate.authorization_state = 'expired_plan_lifts_only_grace';
    candidate.start_at = '2026-12-27T10:00:00+05:30';
    candidate.end_at = '2026-12-27T10:01:00+05:30';
    assert.throws(() => validateSessionReport(candidate, issuance, plan(), limits), /only authorized leg lifts/);
    candidate.contractions = [];
    candidate.weekly_pull_tests = [];
    assert.doesNotThrow(() => validateSessionReport(candidate, issuance, plan(), limits));
    assert.equal(candidate.heart_rate_samples[0].bpm, null);
  });

  it('replays valid per-channel currents and rejects out-of-range changes', () => {
    const candidate = report();
    candidate.phone_overrides.push({
      base_plan_version: 1, changed_at: '2026-12-11T09:30:00+05:30', authorization: 'physio_pin',
      field: 'level_to_current_ua', channel: 'B', level: 2, old_value: 25_000, new_value: 28_000,
    });
    candidate.contractions[0].current_ua.B = 28_000;
    candidate.weekly_pull_tests[0].pulse_only!.current_ua.B = 28_000;
    assert.doesNotThrow(() => validateSessionReport(candidate, issuance, plan(), limits));
    candidate.phone_overrides[0].new_value = 30_001;
    assert.throws(() => validateSessionReport(candidate, issuance, plan(), limits), /channel B exceeds/);
  });
});
