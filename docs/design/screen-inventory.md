# Design inventory

The archive covers the supplied **03 · Core screens, new look** Android page and **02 · Redesign** web page. It contains all 38 original frames and the supplemental weekly pull-test board. User-supplied PNG exports filled the Figma MCP quota gaps. The six [two-channel proposals](../two-channel-unit.md#review-screens) below are the latest review designs for their affected surfaces.

The designs establish presentation and the revised brief establishes behavior. Example patient, date, chart, and measurement values belong in seed data and fixtures. The patient-facing app uses strength levels, plain language, and status labels in addition to color. The local fonts and palette in the brief govern screens added after the redesign. Both products display the prototype status.

## Android

| Screen | Figma node | Screenshot | Behavior to carry forward |
| --- | --- | --- | --- |
| Connect | [37:82](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-82) | [PNG](android-01-connect.png) | Find and connect to one knee unit. Request Android Bluetooth permission where required and show a simulated-unit entry. |
| Unit connected | [37:96](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-96) | [PNG](android-02-unit-connected.png) | Show unit capabilities and battery status. Route a phone with no plan to Scan new plan first. |
| Your plan | [37:127](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-127) | [PNG](android-03-your-plan.png) | Review the imported plan before continuing. Show strength levels in patient-facing copy. |
| Safety check | [37:167](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-167) | [PNG](android-04-safety-check.png) | Collect the required checklist answers. A yes or not sure outcome routes to Talk to physio first. |
| Talk to physio first | [37:189](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-189) | [PNG](android-05-talk-to-physio-first.png) | Explain the blocked state and let the patient go back or leave safely. |
| Today | [33:83](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=33-83) | [PNG](android-06-today.png) | Show plan status and the daily session entry, along with progress and the other app routes. |
| Fit the unit | [37:197](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-197) | [PNG](android-07-fit-the-unit.png) | Show fitting guidance and unit readiness before the check-in. |
| Check in | [37:237](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-237) | [PNG](android-08-check-in.png) | Capture a 60-second resting heart reading, pain, and swelling answers. Mark unavailable readings as missing. |
| Knee position | [37:284](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-284) | [PNG](android-09-knee-position.png) | Guide the required knee position and display angle. Offer the calibration steps when needed. |
| Find your strength | [33:142](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=33-142) | [PNG](android-10-find-your-strength.png) | Use levels 1–10 in the patient view. Each eligible increase requests a simulated test pulse only. |
| Squeeze | [33:191](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=33-191) | [PNG](android-11-squeeze.png) | Show the squeeze phase, countdown, and conspicuous Stop. Heart rate can be unavailable without stopping. |
| Rest | [33:235](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=33-235) | [PNG](android-12-rest.png) | Show rest and its countdown. Keep Stop visible where stimulation can occur. |
| Leg lifts | [37:308](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-308) | [PNG](android-13-leg-lifts.png) | Count raises and straight-knee raises from motion. The default plan has stimulation off during lifts. |
| Check out | [37:344](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-344) | [PNG](android-14-check-out.png) | Capture post-session pain and the at-rest measurements. Persist completion or stop status. |
| How it went | [33:318](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=33-318) | [PNG](android-15-how-it-went.png) | Show the saved session, including actual contractions and leg-lift measurements. |
| Heart and pain | [37:411](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-411) | [PNG](android-16-heart-and-pain.png) | Show heart and patient-reported pain with missing-data and quality labels. |
| Send to physio | [37:387](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-387) | [PNG](android-17-send-to-physio.png) | Use the Android share sheet with the encrypted report. Patient copy says “Squeezes and strength level used.” |
| Why did you stop | [37:440](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-440) | [PNG](android-18-why-did-you-stop.png) | Choose or confirm a stop reason. Any restart is an explicit action and starts at level 1. |
| Pad check | [37:461](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-461) | [PNG](android-19-pad-check.png) | Guide a pad check and refit. Contact recovery alone does not restart output. |
| Knee pain | [37:487](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-487) | [PNG](android-20-knee-pain.png) | Record the patient’s pain and display the same-day stimulation lock. |
| Progress | [37:526](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-526) | [PNG](android-21-progress.png) | Show session and strength history. Distinguish empty or missing data. |
| Weekly pull test | [37:575](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-575) | [PNG](android-22-weekly-pull-test.png) | Capture two manual scale readings and one optional PIN-gated simulated pulse-only result. Track the result separately from training. |
| Knee unit | [37:596](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=37-596) | [PNG](android-23-knee-unit.png) | Show connected unit, capabilities, battery state, and reconnect status. |
| Physio setup | [33:370](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=33-370) | [PNG](android-24-physio-setup.png) | PIN-gate the permitted edits. Store edits as overrides to the signed plan. |
| Move with it | [33:277](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=33-277) | [PNG](android-25-move-with-it.png) | Reserved for Phase 5 and available only where doctor permission and plan settings permit it. |
| Scan new plan | [40:82](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=40-82) | [PNG](android-26-scan-new-plan.png) | Scan a signed plan and preview it. Strip the preview shortcut from the shipped app. |

## Web

| Screen | Figma node | Screenshot | Behavior to carry forward |
| --- | --- | --- | --- |
| Patients | [10:15](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-15) | [PNG](web-01-patients.png) | List assigned physio patients and their review state. Add report through the clinic workflow. |
| Patient review | [10:154](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-154) | [PNG](web-02-patient-review.png) | Show history, charts, report and plan actions, and clinical correspondence. |
| Session | [10:374](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-374) | [PNG](web-03-session.png) | Show the uploaded session timeline with missing segments, test events, and simulated provenance. |
| Plan | [10:480](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-480) | [PNG](web-04-plan.png) | Edit a plan within current doctor limits and show a real QR only when the server has authorized issuance. |
| Add report | [10:740](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-740) | [PNG](web-05-add-report.png) | Upload a report and display accepted, duplicate, conflicting, or refused outcomes with a reason. |
| Printed summary | [10:772](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-772) | [PNG](web-06-printed-summary.png) | Print the A4 summary with space for physio and doctor notes. |
| Patients to review | [11:43](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=11-43) | [PNG](web-10-doctor-patients-to-review.png) | List patients requiring review and distinguish first sign-off from subsequent changes. |
| Patient with limits and notes | [11:128](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=11-128) | [PNG](web-11-doctor-patient-with-limits-and-notes.png) | Show and edit doctor limits, sign off the first plan, write notes, and see an outdated-phone warning when applicable. |
| Phone physio patients | [10:856](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-856) | [PNG](web-07-phone-physio-patients.png) | Responsive version of the physio patient list. |
| Phone patient | [10:896](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-896) | [PNG](web-08-phone-patient.png) | Responsive version of patient review. |
| Phone session | [10:937](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=10-937) | [PNG](web-09-phone-session.png) | Responsive version of session detail. |
| Phone doctor | [11:244](https://www.figma.com/design/R69320fzU16C0iF8Tq5nRV/?node-id=11-244) | [PNG](web-12-phone-doctor.png) | Responsive version of doctor review. |

## Weekly pull-test approval board

[Six review states (PNG)](android-27-weekly-pull-test-approval.png) · [Figma board 42:82](https://www.figma.com/design/8NO6P4dBASsM8EY6Bemvpt/?node-id=42-82)

This board shows the earlier PIN, running, entry, and interruption concepts. Follow the [new simulator profile](../two-channel-unit.md#two-simulated-test-profiles) for the weekly step-up, historical ceiling and repeat gate. An interrupted pull-test contraction contributes a stop event and no pulse-only reading.

## Implementation states beyond the current frames

| Surface | Additional screens or states | Key behavior |
| --- | --- | --- |
| Android connection | Bluetooth permission, scanning, no device, connection failed, reconnecting, simulator selection | Pair one unit only. Show individual component status after connecting. Stop simulated output on disconnect and require explicit restart after recovery. |
| Android plan import | No plan, camera permission, invalid signature, malformed payload, wrong patient, older version, expired code, first binding, create or enter PIN, change preview, confirm rebind | First binding happens in person. The preview shows levels before PIN and can show mA after PIN. Rebind clears the phone's local data only after explicit confirmation and PIN. A valid new plan replaces prior overrides. |
| Android plan lifecycle | Expiry warning, Plan out of date, renewal required, suspicious phone clock | Behavior follows the signed plan window and the configured allow-lifts grace period. Show a clear recovery path for a clock problem. |
| Android measurement and session | Still reference calibration, slow bend, calibration retry, missed samples, heart signal unavailable, safety stop, low battery, background stop | Render gaps as missing and show a distinct stopped state. Preserve the current recording where applicable. |
| Android pull test | Doctor permission absent, PIN entry or failure, pulse gated by safety status, test running, kg entry, interruption | Use the approval board. Unlocking the PIN alone is insufficient to start the simulated test. Store test outcomes separately from training. |
| Android progress and reporting | Empty progress, encryption error, no share target, canceled share, sharing error | Offer safe recovery. The clinic uploads the file, so choosing a share target does not imply a server receipt. |
| Web access and patients | Login, login failure, no assigned patients, add patient, clinic and patient assignment, consent record and withdrawal | Require server authorization for every action. A role switch is limited to users with both roles or demo mode. |
| Web treatment | Edit limit, blocked plan validation, first sign-off pending, changed since sign-off, consent gate, QR unavailable, outdated phone notice | The doctor sets limits, the physio writes within them, and the server enforces issuance. |
| Web reports and review | Loading and empty states, rejected upload, duplicate, Compare, conflicting reports, patient-specific flag review, editable flag rules, no-data charts, print | Retain the accepted report on conflict, give rejection reasons, and show provenance and gaps. |

## Design decisions already resolved

- The redesigned Android Send screen uses strength-level copy. Reports and clinician views retain mA.
- The Figma “Preview: …” buttons, “Go to leg lifts” shortcut, and drawn QR are design scaffolding. Implement full routes and a server-issued QR.
- ACL-024 already has sessions and a signed first plan. “Waiting for your sign-off” belongs to a patient whose first plan has yet to be signed. Show eligible later plan changes in the review queue.
- The redesigned patient overview and printable clinical report may show different details because the surfaces have different roles. The dashboard uses actual validated report data for summaries.

## Archive evidence

Figma calls used one render request per listed frame during this archive attempt. Of 39 requests including the supplemental board, 14 rendered and 25 hit the Starter-plan limit. Previously captured PNGs supplied the supplemental board and the revised Send to physio screen. The shell reported:

```text
Prior approval board recovered: 155926 bytes
New screenshot transfers: 14
Repository PNG files: 15
```

After recovering the Send to physio PNG, the format check reported:

```text
Valid PNG headers, final chunks and dimensions: 16
Temporary transfer files: 0
```
