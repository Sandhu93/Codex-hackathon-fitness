# BLE protocol draft

This draft incorporates the [two-channel unit update](two-channel-unit.md). The scope is a single logical unit with channels A and B and a cabled finger clip.

Phase 0, wire version 1. The application-facing implementation will use an in-process simulated unit. Its commands change simulated state only. The GATT tables define a future interface for bench review. Phone builds in this scope do not transmit stimulation commands to real hardware.

## Service and transport

The thigh unit is one BLE peripheral. The shin sensor reports through the same peripheral. There is one custom service and one bonded unit selected in the app. Version 1 reserves the UUID stem `9f83a7XX-640b-42db-9cab-d70c3856c1a4`, where `XX` is the two-digit suffix below.

| Suffix | Characteristic | GATT operation |
| --- | --- | --- |
| 00 | ACL unit service | Service UUID |
| 01 | Unit information | Read |
| 02 | Unit status | Read, notify |
| 03 | Pad contact | Read, notify |
| 04 | Motion | Notify |
| 05 | Heart intervals | Notify |
| 06 | Button event and liveness | Indicate |
| 07 | Control request | Write with response |
| 08 | Control result and stimulation state | Indicate, read state |
| 09 | Time synchronization | Write with response, indicate reply |
| 0a | Emergency stop | Single write with response, takes priority over ordinary control |
| 0b | Output heartbeat | Single write with response |

An ATT acknowledgment confirms reception of an attribute operation. Only an application-level result and authoritative state confirm acceptance and state, respectively. Use encrypted authenticated access for future command characteristics, subject to separate pairing and firmware review. A peripheral's self-reported role, identity, maximums and provisional flag are not trusted device authentication.

All wire integers are little-endian. IDs and UUIDs are opaque, with UUID bytes in RFC canonical field order. Time is relative to the unit boot in monotonic microseconds (`u64`). A new boot or disconnect terminates the current control epoch. Reconnect reads information, status and pad state again, subscribes, reconciles gaps and acknowledged events, and starts a fresh time-sync estimate. No output command is retried across epochs.

### Framing

Values other than stop and heartbeat are logical messages framed into ATT characteristic values. The per-fragment header is `version:u8, type:u8, message_id:u16, fragment_index:u8, fragment_count:u8`. The payload is the remaining bytes. The fixed 6 bytes fit a 20-byte value at the 23-byte default ATT MTU. Use at most `ATT_MTU - 3 - 6` logical payload bytes in each notification or ordinary write fragment. Bound a logical message to 1,024 bytes. All fragments except the last use the same payload size. Indices start at zero. Reset the fragment assembler on reconnect. A receiver discards incomplete or inconsistent logical messages and never treats malformed, delayed or repeated traffic as fresh telemetry. Each characteristic allows only one logical message in flight in either direction except retained button replay, which still serializes messages on that characteristic.

A future implementation must measure transport behavior on supported phones. If a connection cannot keep critical telemetry fresh, the appropriate behavior is refusal to start or a latched stop.

## Unit information and sensor messages

Draft message IDs below are decimal. Fixed-width fields whose optional values are absent use an explicit validity bit and a canonical zero placeholder. The parser returns absence for an unset bit. A placeholder is never a reported measurement. Unit statuses and bit fields have no implicit fallback.

| ID | Message | Logical bytes in wire order |
| --- | --- | --- |
| 1 | Unit information | `unit_id:16 bytes, boot_id:16 bytes, protocol_minor:u8, unit_version_len:u8, ASCII version:0..32 bytes, capability_bits:u16, flags:u8, initial_battery_state:u8, channel_count:u8, valid_limits:u8, max_A_uA:u32, max_B_uA:u32, max_output_ms:u32, min_rest_ms:u32, strength_check_max_ms:u32, strength_check_gap_ms:u32, max_training_contractions:u16, heartbeat_timeout_ms:u32` |
| 2 | Unit status | `seq:u32, device_time_us:u64, present_parts:u16, ready_parts:u16, battery_state:u8, flags:u8, battery_pct:u8, fault_flags:u16` |
| 3 | Pad status | `seq:u32, device_time_us:u64, contact_A:u8, contact_B:u8`. A state applies to pad contact for that channel. |
| 4 | Motion batch | `segment:u8, first_sample_seq:u32, first_device_time_us:u64, count:u8`, then `offset_us:u32, gx:i16, gy:i16, gz:i16, quality:u8` per sample |
| 5 | Finger-clip interval batch | `first_beat_seq:u32, first_device_time_us:u64, clip_state:u8, count:u8`, then `offset_us:u32, interval_ms:u16, quality:u8` per beat. A detached or unknown clip has a zero count. |
| 6 | Button event | `record_boot_id:16 bytes, event_seq:u32, device_time_us:u64, kind:u8, state:u8` |
| 7 | Button liveness | `seq:u32, device_time_us:u64, pending_events:u16, lost_events:u8` |

Unit information advertises stimulation, thigh sensor, shin sensor, pad sensing, finger clip, button and battery as capability bits 0 through 6. Bit 0 of the unit-information flags is `provisional`. This contract expects channel count 2, in A/B order. The validity mask uses consecutive bits from bit 0 for A max, B max, continuous-output max, minimum contraction rest, strength-check max, strength-check gap, maximum training contractions and heartbeat timeout. Unit-status flags bit 0 is battery-percentage valid. Unit status part bits use the same order as capability bits. The battery state codes are 0 unknown, 1 ready, 2 no new session and 3 stop output. Pad codes are 0 unknown, 1 contact, 2 lost. Clip codes are 0 unknown, 1 attached, 2 off. Segment codes are 0 thigh and 1 shin. Quality codes are 0 unavailable, 1 poor, 2 usable. Reject unknown required safety values.

Each motion batch covers only one segment. Positive gravity components are unit vector components in the unit's declared local right-handed frame; encode with 16,384 counts per unit. Calibration learns the projection for each segment from the straight position and slow bend. The app estimates knee angle from gravity in each segment's calibrated plane without subtracting absolute sensor headings. A quality code of poor or unavailable invalidates the value. Acceleration-dominated movement and other ambiguous geometry must be rejected or marked unavailable. The measurement implementation and limits require separate tests. A batched heart interval refers to the time of the later beat. Heart rate and resting RMSSD are calculated only with usable data. A missing heart stream does not affect output eligibility.

Offsets increase within a batch and first offset is zero. Sequence and liveness tracking are per characteristic and per motion segment. Match the two segments by synchronized sample time within the calibration algorithm and mark gaps when they cannot be matched. For report context, store the nearest usable evaluation to the button event as nullable angle and heart rate. A later sample may not rewrite an already exported report.

### Packet size and sampling check

A motion batch has 14 header bytes and 11 bytes per sample. One sample is 25 bytes. Four samples are 58 bytes. At MTU 23, four-sample batches require five fragments (14 logical bytes available per fragment). At MTU 185, the same batch needs one notification. With a proposed simulator fixture cadence of 50 samples/s per segment and four samples per batch, that is 25 complete motion notifications per second at MTU 185, or 125 fragmented notifications per second at the default MTU, before status and other traffic. These are framing calculations. Fixture cadence is not a promise for a wearable. Test both MTUs and fragmented, missing and out-of-order delivery.

Button events use codes 1 press and 2 release. State codes 0 released and 1 pressed describe the reported physical state. A press requests immediate stop locally during simulated output. The app may ask the patient whether they felt pain, and it records a knee-pain stop only from the patient's answer. Button channel liveness continues even if nobody touches the button. Unit status, pad status and button liveness have a proposed simulator cadence of 100 ms, separate from the decision deadlines.

### Button replay and time sync

The sender retains events keyed by `(unit_id, record_boot_id, event_seq)` until the app acknowledges the highest contiguous stored sequence for that boot. A replay request starts after the last stored cursor. The app acknowledges only after an atomic durable insert or confirmed duplicate. Reconnect and replay preserve both original time and identity. Normal duplicate events do not trigger new actions. Missing events are represented as an explicit gap. If the sender cannot guarantee retained history or indicates overflow, surface a fault and block new output pending reconciliation. Future firmware must show that its retention and reboot behavior meet this contract before the system can claim lossless capture.

Time-sync requests carry a token and the phone monotonic transmit timestamp in microseconds (`u32, u64`). Replies echo both and add unit receive and transmit times (`u64, u64`). The phone collects its local receive time, estimates offset using a low-round-trip observation and tracks uncertainty and boot changes. Reject RTC-based alignment. Unit or phone wall-clock timestamps are not used to judge sensor freshness. Future quality gating and coverage must be measurable before use on a wearer.

## Control contract

Control results carry `connection_epoch:u32, request_id:u32, result:u8, state:u8, reason:u8, device_time_us:u64`. Command payload begins `connection_epoch:u32, request_id:u32, opcode:u8`. Replays of the identical request ID and payload return the result without repeating an action. The same ID with a different command is rejected. Request IDs increase per epoch without reuse. The app-facing contract tracks requested, acknowledged and actual state independently. Unknown opcodes and unknown required fields are refused.

| Opcode | Command | Additional payload and effect |
| --- | --- | --- |
| 1 | Open session | `plan_version:u32, enabled_mask:u8, effective_limit_A_uA:u32, effective_limit_B_uA:u32, max_on_ms:u32, min_rest_ms:u32`. Mask bits 0 and 1 identify enabled A and B. Bind a transient simulator session to the validated signed plan and effective local overrides. |
| 2 | Start output event | `kind:u8, level:u8, current_A_uA:u32, current_B_uA:u32, frequency_hz:u16, width_us:u16, ramp_up_ms:u32, hold_ms:u32, ramp_down_ms:u32`. Kinds 0 training, 1 strength check, 2 pull-test contraction. One level and timing profile apply to both. |
| 3 | Close session | No payload. Force zero and invalidate authorization |
| 4 | Read button backlog | `record_boot_id:16 bytes, after_seq:u32`. Replay in order |
| 5 | Acknowledge button events | `record_boot_id:16 bytes, through_seq:u32`. Acknowledge persisted contiguous history |

Current is wire-encoded in integer microamps, with 1,000 µA per mA. A disabled channel requires a zero command current. Validate both channel currents before starting either one. The unit owns pulse timing between channels. The app sends one request and never schedules a channel independently.

The stop and heartbeat characteristics use independent single-value messages below 20 bytes: `version:u8, connection_epoch:u32, sequence:u32` each. Stops are idempotent. A recognized stop moves both simulator channels to zero without waiting on any queued start. Start, heartbeat, timers and stop share one simulator state machine. Serialized dispatch uses monotonic deadlines checked just before any transition to output.

Draft result codes are 0 accepted, 1 duplicate, 2 invalid, 3 unsupported, 4 refused by limits, 5 refused by safety, 6 stale data, 7 not ready, 8 configuration missing. Use states `idle`, `armed`, `rampUp`, `hold`, `rampDown`, `rest`, `latchedOff`; map codes 0 through 6 in that order. A state indication records state, active kind and level if any, countdown/phase time and a typed stop reason. In this prototype those values are simulated.

## Safety behavior

- The app checks valid, bound plan and session authorization, doctor permissions, current and top level, safety answers, swelling/redness/heat, previous knee-pain stop for that local day, all relevant unit capabilities, pads, battery and sensor freshness before allowing a simulated start. Any output or level outside the stricter applicable constraint is refused rather than clamped. A missing unit maximum current, maximum continuous output or minimum zero-output rest blocks output. A non-simulator advertising `provisional=true` is refused.
- In the simulator, use zero output on both channels on app Stop, unit button press, pad loss on A or B, Bluetooth loss, app close/background/back, low-battery stop, or stale mandatory data. Pad contact, unit status and button liveness become stale at 500 ms. Either motion channel becomes stale at 1 s. Clip off or missing heart data shows “Not available” and never stops output. Pad contact must be positively established for enabled channels. Recovery requires refitting where applicable and an explicit joint restart at level 1, then step up at most to the previous used level within all other limits.
- The simulator's independent heartbeat watchdog trips at 1 s without a valid heartbeat while output is on. A proposed test schedule is a heartbeat each 250 ms. Once latched off, delayed heartbeats, reconnects, returning to foreground and reopening the app cannot restart output. If the transport disappears, the phone shows interrupted and no longer authorizes any output. A future real device must show its own stop and watchdog behavior on a bench before any external output integration.
- The simulator provides an independent maximum continuous output timer, including ramps. It tracks contraction rest from the instant both channels went to zero, and a separate minimum gap after a strength check. Observe the stricter rest when both plan and unit specify a contraction rest. At a simultaneous stop and start or phase transition, zero wins. Only acknowledged state can display a level as active. Keep large Stop visible during all simulated-output phases.
- The normal plan expiration is checked at session start. A valid active session keeps its authorization across normal expiry, subject to the existing stop conditions. A later start is evaluated anew under the plan clock and never auto-resumes. See [file-formats.md](file-formats.md#phone-import-and-session-authorization).

### Provisional simulator settings

| Setting | Simulator only |
| --- | --- |
| Unit maximum current | Simulated ceiling of 100 mA on each channel, reported separately |
| Patient maximum current | Signed doctor ceiling supplied separately for A and B |
| Maximum continuous output | 20 s including ramps |
| Minimum zero-output rest between contractions | 12 s, with the sample training plan using 50 s |
| Strength-check limits | 3 s maximum, then at least 5 s between strength checks |
| Pull-test contraction | 2 s ramp up, 5 s hold, 2 s ramp down. At least the plan rest before another. Provisional simulator only. |
| Training contractions per session | At most 20 |
| Heartbeat timeout | 1 s |
| Battery below 20% | Unit denies a new session |
| Battery below 10% | Unit signals stop output |

The pulse-only weekly pull test requires doctor permission for the pull test and stimulation, the physio PIN and a separate explicit action. A completed test is marked as a test, with an optional typed kg reading, and contributes no training squeeze. The two patient-pulled measurements are typed scale values and issue no commands.

The [separate test profiles](two-channel-unit.md#two-simulated-test-profiles) distinguish a strength check from a pull-test contraction. Pull-test preparation uses strength checks and the patient's previously used maximum level. Record A/B current, level, and an eligible kg reading as a test. In an early stop, keep the stop event and leave the kg result unavailable.

## Acceptance checks

Run the simulator with normal samples, pad loss, a button press and replay, disconnect, each low-battery state, poor heart data, missing limits and a shin gap. Check thresholds just before and at 500/1,000 ms, both motion streams independently, stale copies that must not reset freshness, an incomplete logical message, a replayed command, out-of-order samples, stop-during-start arbitration, and late messages after disconnect. Check the heartbeat timer on a simulated unit with app processing stopped. A foreground recorder may keep logging with the screen locked. The simulated output still follows the background stop rule.

Sources: [Bluetooth SIG ATT](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/Core_v7.0/out/en/host/attributeprotocol-att--specification.html), [Bluetooth SIG GATT](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/Core-62/out/en/host/generic-attribute-profile--gatt-.html). The project's UUIDs, messages, rates and timing above are proposals. No BLE or hardware trial has been run.
