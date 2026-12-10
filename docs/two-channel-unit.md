# Two-channel unit update

This decision supersedes the single-channel and thigh-strap heart sensor assumptions in the original architecture and wire drafts. The application and server remain prototype-only. Output events are simulated.

## Channels and safety

- One patient strength level from 1 through 10 selects the configured current independently for Channel A and Channel B. Keep mA out of patient screens.
- The doctor's maximum current is set for each channel. Each channel has its own current table, enabled state and muscle label. The physio chooses the label and enabled state. No muscle is assigned to Channel B in code. Offline edits and their override records identify the affected channel where applicable. Use the signed allowed fields and ranges.
- The plan shares pulse rate, pulse width, both ramps, hold, rest and contraction count across channels. The unit owns the pulse timing between channels.
- Evaluate both enabled channels before accepting an output request. If either exceeds any applicable ceiling, reject the entire request. Disabled channels stay off. A pad loss on A or B stops both channels, as does any other existing stop rule. All restart gates apply to the pair and restart together at level 1 after an explicit action.
- The unit reports channel count, maximum current and pad-contact status per channel. An output request describes both channels' current values. The simulator can independently drop A or B pad contact. Report each contraction's level and both currents, and include the channel on every pad event.
- Heart rate comes from a finger clip connected by a short cable. Clip off means “Not available” and does not stop output. HRV remains a resting measurement.

## Two simulated test profiles

| Action | Timing | Eligibility and recording |
| --- | --- | --- |
| **Strength check** on the `+` button in Find your strength | At most 3 s, then at least 5 s before another strength check | Used to step through levels. Count separately from training. |
| **Pull-test contraction** on the physio's Run test pulse button | Provisional simulator-only 2 s ramp up, 5 s hold and 2 s ramp down. One contraction per press and at least the plan rest before repeat, 50 s in the default plan. | Physio PIN, doctor clearance, all stimulation gates, and an earlier level for this patient are required. Step up using strength checks and cap at the earlier highest level and current plan limits. No earlier level disables this action. Save level, both channel currents and kg marked as a test. On early stop, keep the stop event and discard the pulse-only reading. Never count it as training. |

The sim unit’s duration, current, pad contact, heartbeat and Stop rules apply to the pull-test contraction. The provisional numbers are simulator inputs.

## Review screens

| Surface | Rendered screenshot | Editable Figma |
| --- | --- | --- |
| Android fit, pad check, physio setup and knee unit | [Review board](design/android-two-channel-review.png) | [Four Android screen proposals](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=51-82) |
| Web plan | [Plan proposal](design/web-two-channel-plan-review.png) | [Plan frame](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=20-18) |
| Web session | [Session proposal](design/web-two-channel-session-review.png) | [Session frame](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=20-284) |

The originals remain in the design archive. The proposals use synthetic currents and muscle labels. Mock controls and the mock QR have no runtime behavior. The separate weekly pull-test review board predates the historical-level gate and step-up flow described here.
