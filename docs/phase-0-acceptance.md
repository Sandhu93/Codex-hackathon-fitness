# Phase 0 acceptance plan

## Release gates

| Phase | Demonstration |
| --- | --- |
| 0 | Review both redesigned screen sets, architecture, model, toolchain, BLE and files. Review the simulator-only pull-test screens. Close or explicitly defer decisions below. |
| 1 | Seed a local clinic and call the Fastify API. Pass permissions, plan issuance, and signed/decrypted fixture tests. |
| 2 | Complete doctor and physio workflows in the responsive React app. Show side-by-side screenshots with Figma at laptop and phone widths, including a one-page A4 preview. |
| 3 | Run a full Android session with the simulator. Exercise a pad lift, reported pain, and disconnect, and verify screen lock recording and safe stopping. |
| 4 | Perform the end-to-end handoff between clinic and phone using a real QR and one encrypted report. Confirm visible dashboard numbers against the same report in the app. |
| 5 | Finish the doctor-gated “Move with it” simulator mode, accessibility, documentation, and a clean Windows setup verification. |

## Tests to add in the designated implementation phases

### Trusted plan and clinician workflows

- A physio cannot change limits, sign off, read across clinic boundaries, or access an unassigned patient. A doctor cannot edit the physio's plan. Confirm the membership and assignment checks server-side on direct requests.
- With limits absent, first sign-off absent, or consent absent, the server refuses first QR issuance. Audit the recorded doctor, plan hash and version, and sign-off time separately from the QR signature.
- Issue a later in-limit plan immediately and show it in the doctor's review queue. With tightened limits, suppress issuance for an out-of-limit plan and compare the last reported effective plan with current limits.
- Reject an absent signature, modified payload, unknown key, wrong patient, expiry, and stale version. Show the first patient code before binding. Require the PIN and local-data clearing for rebinding. Treat reimports of an identical signed version as idempotent without clearing overrides on a no-op.
- Warn at the specified expiry point. Exercise just before expiry, crossing expiry in a session already started, start after expiry, lifts-only grace, and grace end. Starting pulsed work during a new session requires a valid plan, including weekly tests. Cover rollback and a future issue time.
- Refuse phone overrides for read-only fields, wrong direction, out-of-range values, or an effective configuration above app, plan, doctor, or simulated unit limits. Preserve the signed document and add an auditable override record. A new plan replaces overrides without extending the prior plan.
- Rejected uploads include missing or withdrawn consent, wrong patient, unreadable or tampered ciphertext, and invalid schema. Identical reports are skipped even if re-encrypted. Conflicting content is presented for comparison and the first accepted copy remains authoritative. A new install ID raises a flag, and no report value becomes zero by default.

### Output simulation, recording, and measurements

| Test | Expected result |
| --- | --- |
| Request a disallowed level or exceed any cap | Reject the command and keep output at zero. |
| Unit does not report one of its required limits | Refuse output. |
| Non-simulator advertises the provisional flag | Refuse the unit. |
| Positive or uncertain safety response, swelling/redness/heat, lack of clinician permission, same-day knee-pain stop, or expired eligibility | Lock the relevant mode and show the patient why. |
| App Stop, unit button, pad loss, disconnect, background/closure, back, low battery stop state, or stale safety/motion channel | Simulated output drops to zero. Persist the event and gap where applicable. |
| Heartbeat loss even if app cannot send Stop | Simulator independently drops simulated output. |
| Heart-rate gap or poor resting quality | Record a gap or unavailable result. The heart-rate channel alone cannot stop output. |
| Interrupted output followed by reconnect or pad repair | Record recovery and keep output zero until an explicit patient action. Restart at level 1 and cap it at the previous level. |
| Screen lock during active recording | Keep recording and accurate elapsed time where the app is allowed to run. Apply the stop rule when the app loses visibility. |
| Continuous-time limit, minimum rest, test profile, or contraction count exceeded | Reject the request at the planned output boundary in app and simulator tests. |
| Weekly manual and pulse-only readings | Manual entry creates no output event. Pulse-only requires all gates and has a visible Stop. Successful pulse-only creates a test event and no training contraction. Skip or interruption leaves the measured value missing. |
| Different heading drift on both motion sensors | Gravity-based knee angle remains unchanged for identical fixture motion. |
| Hysteresis, per-rep baseline, timestamp gaps | Count crossings once, compute sag within a lift, and mark incomplete windows rather than fill data. |
| Editable clinical flags | Evaluate the configured thresholds on qualifying data. Exercise a missing denominator and missing samples. |

### End-to-end synthetic fixture

Create limits and a first plan, then obtain recorded sign-off and consent. Import the issued QR on a fresh install in person by confirming the displayed code and recording the PIN. Run a labelled simulated session with a pad interruption and a later explicit restart. Export one report, upload it, and verify that totals, pain markers, test and training classification, gap locations, and strength entries match the phone. Repeat with the same file and with conflicting content for repeat-ingest and comparison checks. Keep real patient information out of all fixtures.

## Decisions for review

1. **Test timing resolved.** The [two-channel decision](two-channel-unit.md#two-simulated-test-profiles) specifies separate strength checks and pull-test contractions, their respective gaps, the pull test's historical-level gate, and recording and interruption rules.
2. **Two-channel stop cases.** Exercise out-of-range current and pad loss independently on A and B, global stop and joint level 1 restart, and clip-off with stimulation continuing in simulation.
3. **Clock rollback and the grace window.** The plan is treated as expired when time goes backwards. The draft refuses the grace window while its timing cannot be established reliably. An already-running session never expires mid-session, and its independent stop rules still apply.
4. **Prototype design review.** All original screenshots are archived from Figma and the supplied ZIPs. The six updated two-channel designs are rendered for review. The weekly pull-test walkthrough still needs its historical-level gate and step-up states when it is implemented.
5. **Clinic permissions.** The brief does not assign patient creation or clinic-wide flag-rule editing to a specific role. Confirm each role grant before wiring the corresponding write action. The rest of the role matrix is settled.
6. **Standalone weekly readings.** The draft includes readings taken outside a session in the next encrypted session report. Each test has a stable ID so repeating an export cannot create a duplicate. Confirm if the clinic instead needs an immediate handoff for those readings.

All endpoints, measurements, and simulator behavior remain to be implemented and tested. This document records acceptance criteria rather than completed test results.
