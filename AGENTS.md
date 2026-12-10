# ACL Rehab Software

## Scope and exclusions

Build the Android patient app, responsive clinic web app, local server, shared schemas, and a simulated wearable. The simulator is the only implementation that can emit stimulation events. Keep the real unit boundary at the draft Bluetooth contract. Hardware, firmware, PCB, enclosure, and physical stimulation are outside scope.

Exclude iOS, Unity, patient web login, chat, video calls, payments, AI features, gamification, sensor-inferred pain, a derived pain or readiness score, return-to-sport decisions, third-party analytics, and unapproved cloud services. Patient-reported pain uses the 0–10 answers in the brief.

## Roles and permissions

| Action | Doctor | Physio |
| --- | --- | --- |
| See patients assigned to them | Yes | Yes |
| Set limits, including absolute maximum current | Yes | No |
| Write instructions to the physio | Yes | Read only |
| Create or change a plan within the limits | No | Yes |
| Sign off on a plan | Yes | No |
| Upload reports, exchange clinician notes, print a summary | Yes | Yes |

Scope all patient actions to the clinic and assigned patients. The role switch is available to users with both roles or in demo mode. Audit changes to limits, plans, sign-offs, and reports. Patients are identified by code. Store no names, contact details, or dates of birth. Seed a clinic, one doctor, one physio, and example patients. Seed ACL-024 with an already signed first plan and sessions.

A doctor must set limits before a physio creates a plan. Track clinical sign-off as doctor, time, plan version, and plan hash. Keep the Ed25519 issuer signature separate. Release the first QR once the doctor has approved the first plan and a named clinic user has recorded consent. Later in-limit changes can be issued immediately and appear as “Changed since your sign-off” until a doctor reviews them. Refuse QR issuance for a plan outside current limits. If the last report used an older plan and limits were tightened since, show “Phone not updated: contact the patient”.

Record who consented (patient or parent/guardian), adult or under 18, notice version, language, date, method, and the named clinic user who recorded it. The notice covers sensor data and WhatsApp or email sharing. Refuse report uploads when consent is absent or withdrawn. Hash passwords, use secure session cookies in HTTPS deployment, and rate-limit login.

## Clinical behaviour and prototype limits

Use the [two-channel unit update](docs/two-channel-unit.md) as the current product contract for channel A/B, the cabled finger clip, and both simulator test profiles. It supersedes scalar current and generic test-pulse assumptions in earlier drafts.

The plan values in the brief are configurable simulation fixtures. The University of Delaware guideline supports the stated pulse width, rate, ramp-up time, and on-time. Clinical decisions and treatment settings are for the clinician. The prototype presents clinician review flags and makes no treatment decisions. The clinic can edit flag rules.

- Apply the signed plan and doctor ceilings and the unit-reported limits. Reject over-limit requests. Require the unit's maximum current, maximum continuous output, and minimum zero-output rest. A signed plan may only tighten them.
- Lock stimulation on a positive or uncertain safety answer, new swelling/redness/heat, lack of doctor permission, a same-day knee-pain stop, or expired plan eligibility. Evaluate plan expiry at the beginning of a session. Keep the clock rollback check and the limited, safety-checked lifts-only grace as specified in the brief.
- Stop simulated output on app Stop, unit button, pad loss, disconnect, app background/closure, back navigation, low battery, or stale safety/motion channels. Heart-rate loss displays “Not available”. The simulator independently stops on loss of the output heartbeat. The Stop control stays visible whenever output can occur.
- Interruption sets output to zero. Resume requires a clear patient action, appropriate refitting, level 1, and a ceiling at the previous level.
- Provisional simulation values are simulator-only. Refuse any non-simulator unit that reports the provisional flag. The app consumes reported battery state. Keep provisional thresholds out of the real-unit boundary.
- Calculate knee angle without relying on either sensor's heading, count raises with thigh-angle hysteresis, and derive sag relative to the start of the rep. Show resting RMSSD only with adequate signal quality. Record pain only as reported by the patient.
- The weekly pull test requires doctor clearance. Manual readings never initiate stimulation. The pull-test contraction additionally requires the physio PIN, a permitted stimulation state, and an eligible historical level. Use the distinct simulator-only profile above. Its measurement is a test, and a skipped or interrupted reading stays empty.
- Keep “Move with it” off by default and build it last. It requires explicit doctor permission, triggers on the rising angle crossing, and rearms only below 30% of range.

## Working rules

1. Do only the current phase. Ask before adding features. At each phase gate, show deliverables, real command output, and what remains untested. Wait for the user to continue.
2. Never claim real hardware works. Show “Prototype, not for use on patients” in both apps and make no diagnosis or treatment claims. Patient use needs electrical safety testing, regulatory approval, and ethics clearance first.
3. Use only the specified redesigned Figma pages. Use the Figma design for visuals and the brief for behavior. Ask if they conflict. Keep example values in fixtures. Keep only the intended production entry points.
4. Commit at the end of each phase with a clear message. Preserve all earlier phases and user edits.
5. Begin in this new directory. Do not use other companies' code, protocol, design, name, or branding, or files from other projects on this computer.
6. Verify current library versions in official sources before choosing. The project runs on Windows, without Docker or any Conda distribution.
7. Follow the latest approved addendum wherever it and the original brief differ.
