import assert from 'node:assert/strict';
import test from 'node:test';
import {
  channelIds, consentSchema, limitsSchema, planCodeClaimsSchema,
  planCreateSchema, reportEnvelopeSchema, reportPlaintextSchema,
} from '../src/index.ts';

test('doctor and physio schemas keep independent channel current settings', () => {
  assert.deepEqual(channelIds, ['A', 'B']);
  assert.ok(limitsSchema.required?.includes('maxCurrentChannelAMa'));
  assert.ok(limitsSchema.required?.includes('maxCurrentChannelBMa'));
  const channels = planCreateSchema.properties?.channels;
  assert.deepEqual(channels?.required, ['A', 'B']);
  for (const id of channelIds) {
    const channel = channels?.properties?.[id];
    assert.deepEqual(channel?.required, ['enabled', 'muscle_label', 'level_to_current_ua']);
    const table = channel?.properties?.level_to_current_ua;
    assert.equal(table?.minItems, 10);
    assert.equal(table?.maxItems, 10);
  }
});

test('signed QR cannot drop its clinic namespace or a channel', () => {
  assert.ok(planCodeClaimsSchema.required?.includes('a'));
  assert.equal(planCodeClaimsSchema.properties?.a?.format, 'uuid');
  assert.equal(planCodeClaimsSchema.properties?.m?.minItems, 2);
  assert.equal(planCodeClaimsSchema.properties?.m?.maxItems, 2);
  assert.equal(planCodeClaimsSchema.properties?.s?.const, true);
  assert.deepEqual(planCodeClaimsSchema.properties?.r?.required, []);
});

test('clinic consent and report upload schemas reject fields outside the contract', () => {
  assert.equal(consentSchema.additionalProperties, false);
  assert.equal(reportEnvelopeSchema.additionalProperties, false);
  assert.equal(reportEnvelopeSchema.properties?.format?.const, 'aclr');
  assert.equal(reportPlaintextSchema.additionalProperties, false);
  assert.equal(reportPlaintextSchema.properties?.schema_version?.const, 1);
});

test('report captures channel-specific pad contact and an unavailable clip reading', () => {
  const pad = reportPlaintextSchema.properties?.pad_events?.items;
  assert.ok(pad && !Array.isArray(pad));
  assert.ok('required' in pad && pad.required?.includes('channel'));
  assert.equal('required' in pad && pad.required?.includes('pad'), false);
  const sample = reportPlaintextSchema.properties?.heart_rate_samples?.items;
  assert.ok(sample && 'oneOf' in sample);
  assert.equal(sample.oneOf?.[1]?.properties?.bpm?.type, 'null');
  assert.equal(sample.oneOf?.[1]?.properties?.quality?.const, 'unavailable');
});

test('interrupted pull-test contractions cannot carry a pulse-only measurement', () => {
  const item = reportPlaintextSchema.properties?.weekly_pull_tests?.items;
  assert.ok(item && 'oneOf' in item);
  assert.deepEqual(item.oneOf?.[1]?.properties?.status?.enum, ['interrupted', 'skipped']);
  assert.equal(item.oneOf?.[1]?.properties?.pulse_only?.type, 'null');
});
