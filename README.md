# ACL Rehab Motion Kit

Guided home physiotherapy after ACL reconstruction, with a record of each session for the physiotherapist and doctor to review.

**Prototype, not for use on patients.**

![Concept render showing the thigh unit, electrode pads, shin sensor, Stop control and finger clip](hardware/scene/nmes_labelled.png)

*Wearable concept render. The hackathon app runs with a simulated unit.*

## Why I built it

Within a year, two of my closest friends and a colleague tore their ACLs and had reconstruction surgery. I saw how hard physiotherapy could be at home after surgery. In the first few weeks, even a straight leg lift could be difficult. I wanted to explore how a home session could guide them through the exercises and give their physiotherapist and doctor a shared record of what happened between visits.

The device concept pairs guided exercises with clinician-prescribed neuromuscular electrical stimulation (NMES). The Aspetar ACL rehabilitation guideline recommends NMES early after surgery to support muscle activation. The prototype demonstrates the home-session and review workflow. Recovery outcomes and electrical safety have yet to be evaluated. [Aspetar ACL rehabilitation guideline](https://www.aspetar.com/en/professionals/aspetar-clinical-guidelines/recommendations-on-rehabilitation-after-aclr)

## What the hackathon demo includes

| Component | What to look at |
| --- | --- |
| **Android patient app** | Simulated wearable, guided fitting, a vibration cue for each squeeze, an animated leg-lift guide, and an offline JSON session export. [Android source and build instructions](android-mock/README.md) · [Squeeze screen design](docs/design/android-11-squeeze.png) |
| **Clinician dashboard** | Doctor and physiotherapist views of the same imported session, including completed and interrupted squeezes, patient-reported pain, and sensor gaps. [Dashboard](dashboard-mock/index.html) · [Session review design](docs/design/web-two-channel-session-review.png) |
| **KiCad electronics** | Two-channel concept schematic and PCB, developed with ChatGPT through the KiCad MCP connection. [Rev 0.2 KiCad project](hardware/rev0.2/nmes_unit.kicad_pro) · [Schematic PDF](hardware/rev0.2/nmes_unit_schematic.pdf) · [Board STEP](hardware/rev0.2/nmes_unit.step) · [Gerbers, BOM and placement files](hardware/rev0.2/fab/) |
| **B enclosure** | Enclosure developed with the FreeCAD MCP workflow. The shared exports include the base, lid, strap slots, Stop cap and light pipe. [Assembly STEP](hardware/enclosure/B_case/case_B_assembly.step) · [Part STEP and STL files and CAD source](hardware/enclosure/B_case/) · [Exploded view](hardware/enclosure/exploded_view.png) |
| **Blender concept render** | A labelled still and a rendered exercise animation made with Blender through MCP. [Animation](hardware/scene/nmes_exercise.mp4) · [Blender project](hardware/scene/nmes_scene.blend) |

## How a session reaches the care team

```mermaid
flowchart LR
    A["Android guided session"] --> B["Export session JSON"]
    B --> C["Import into local dashboard"]
    C --> D["Physiotherapist and doctor review"]
```

The phone vibration marks the start of a simulated squeeze. The finger-clip reading is simulated, and the app shows HRV as unavailable because the demo has no beat-to-beat readings. Pain comes from what the patient enters. The phone's gravity sensor supports a tilt demonstration. A wearable with thigh and shin sensors is the concept for measuring knee angle.

## Try it first

On Windows, double-click [START-PROTOTYPE.cmd](START-PROTOTYPE.cmd) for the browser demo, which includes patient, physio and doctor views. Open [START-DASHBOARD.cmd](START-DASHBOARD.cmd) to review sample sessions or import an Android export. Both run offline without a server or npm setup.

## Run the phone-to-dashboard demo

1. Install the demo APK on Android 8.0 or newer. To build it from this repository, follow the [Android build instructions](android-mock/README.md#rebuild).
2. Open **ACL Rehab Mock**, connect the simulated unit, and run a session. The app shows a fitting guide, simulated squeeze cycles, and a leg-lift animation. During the tilt demo it uses the phone's gravity sensor to count tilt cycles.
3. At **Send to your physio**, tap **Save demo report file** and save it to Downloads. Copy the JSON file to your PC.
4. Double-click `START-DASHBOARD.cmd` on Windows or open [dashboard-mock/index.html](dashboard-mock/index.html). Select **Add report**, choose the JSON file, then select **Open report**. The dashboard runs offline and requires no server or npm setup.

| Dashboard view | What it shows |
| --- | --- |
| **Physiotherapist** | Session history, completed and interrupted squeezes, strength levels, and patient-reported pain |
| **Doctor** | Sessions flagged for review with the events that triggered each flag |
| **Session review** | Timing, reported symptoms, stop and pad-check events, simulated pulse with gaps, and phone tilt cycles |
| **Print summary** | A one-page session summary for printing or saving as a PDF |

The dashboard imports only simulated reports. It stores reports in the browser's local storage when available. Example sessions for a patient are hidden once the first Android report for that patient is imported. Identical reimports are skipped. A conflicting file with the same session ID leaves the stored report in place.

Channel current, knee sag, clinical leg lifts, pull-test strength, and HRV display **Not recorded** when no measurement was captured. The phone's tilt count is shown under its own label.

## Run the browser simulator

Double-click `START-PROTOTYPE.cmd` on Windows or open [prototype/index.html](prototype/index.html) in your browser. This route starts without npm, PowerShell, a server, or a network connection.

1. Start in **Patient**. Enter starting pain, clear the demo check, and start the simulated session.
2. Try **Lift pad A** or **Lift pad B**. Both channels stop. Refit the pad, then choose **Resume at level 1**. Removing the finger clip leaves the session running and marks pulse unavailable.
3. After the session, enter finishing pain and save. **Physio** shows the completed report, including each recorded level and A/B current. **Doctor** edits the two ceilings. **Physio** publishes a plan with channel labels and separate current tables.

The browser simulator has synthetic output, accelerated timing, demo-role switching, and browser-local storage where available.

## Hardware status

![Exploded B enclosure showing the lid, PCB, battery and base](hardware/enclosure/exploded_view.png)

The B enclosure was designed around the Rev 0.2 PCB. The original Rev 0.1 schematic is in the top-level hardware folder. Physical fit and electrical safety remain unverified. The animation illustrates the optional assisted-lift concept. The phone demo sequences simulated squeezes before the leg lifts. [Rev 0.2 design notes](hardware/rev0.2/DESIGN_NOTES.md)

## Run the dashboard tests

Run from the repository root with Node.js on your PATH.

```powershell
node --test .\dashboard-mock\report-model.test.mjs
```

The dashboard tests cover session totals, missing readings, duplicate and conflicting reports, and gaps in the pulse timeline. The demo has also been checked end to end with a JSON export from an Android phone, including the 360 px dashboard layout and one-page print view.

## Design and implementation notes

| Document | Contents |
| --- | --- |
| [Architecture](docs/architecture.md) | App boundaries, permissions, and end-to-end flow |
| [Data model](docs/data-model.md) | Clinic, plans, consent, reports, and audit history |
| [Toolchain](docs/toolchain.md) | Proposed versions, sources, and Windows setup |
| [BLE protocol](docs/ble-protocol.md) | Draft single-unit contract and simulator behavior |
| [Two-channel unit update](docs/two-channel-unit.md) | Current hardware scope, simulator test profiles, and six review screens |
| [File formats](docs/file-formats.md) | Draft signed QR, encrypted report, and validation rules |
| [Screen inventory](docs/design/screen-inventory.md) | Figma references, captured previews, and implementation states |
| [Acceptance plan](docs/phase-0-acceptance.md) | Phase gates, verification scenarios, and pending decisions |
| [Phase 0 evidence](docs/phase-0-evidence.md) | Observed command output and design archive status |
| [Working rules](AGENTS.md) | Scope, permissions, and prototype requirements |

The shared schemas and local clinic API are in `shared/` and `server/`. The [signed plan and encrypted report contract](docs/file-formats.md) describes the clinic integration. The offline phone-to-dashboard demo uses plaintext JSON for simulated sessions. [Phase 1 evidence](docs/phase-1-evidence.md) records the API verification status.

## Run the local API on Windows

Use Node.js 24 LTS with npm. The commands below work in Windows PowerShell and PowerShell 7. If Node is installed off PATH, prepend its directory in each terminal. On the development PC it is `D:\Programs\nodejs`.

```powershell
$env:Path = 'D:\Programs\nodejs;' + $env:Path
$env:DEMO_CLINIC_PASSWORD = Read-Host 'Choose a local demo password (12–128 characters)'
./scripts/setup-local.ps1 -Seed
npm start
```

Setup installs the dependencies, generates the Prisma client, applies the SQLite migrations, and generates local development keys when `server/.env` is absent. Seeded usernames are `demo-doctor` and `demo-physio`, in clinic `ACL-DEMO`. Use synthetic data only. Keep the generated environment file and SQLite database private.

The API listens at `http://127.0.0.1:4317`. Its OpenAPI JSON is at `/api/v1/openapi.json`. In another PowerShell terminal:

```powershell
$env:Path = 'D:\Programs\nodejs;' + $env:Path
Invoke-RestMethod http://127.0.0.1:4317/api/v1/health
$env:ACL_SMOKE_USERNAME = 'demo-doctor'
$env:ACL_SMOKE_PASSWORD = Read-Host 'Local demo password'
npm run smoke:api
npm run typecheck
npm test
```

For a SQLite backup, run `npm run backup -- D:\path\acl-local-backup.db`. Choose a new destination outside version control.
