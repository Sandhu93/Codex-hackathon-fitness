# ACL Rehab Software

An offline demo of a home ACL rehab session and clinician review. The Android app records a simulated session and exports a JSON file that the local dashboard can open.

**Prototype, not for use on patients.**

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

## Review the hardware prototype

| Area | Files for evaluation |
| --- | --- |
| Rev 0.2 electronics | [KiCad project](hardware/rev0.2/nmes_unit.kicad_pro), [schematic PDF](hardware/rev0.2/nmes_unit_schematic.pdf), [assembled board STEP](hardware/rev0.2/nmes_unit.step), [design notes](hardware/rev0.2/DESIGN_NOTES.md), [Gerbers, BOM and placement files](hardware/rev0.2/fab/) |
| B enclosure | [Exploded view](hardware/enclosure/exploded_view.png), [assembly STEP](hardware/enclosure/B_case/case_B_assembly.step), [part models, printable STLs and CAD source](hardware/enclosure/B_case/) |
| Concept demo | [Labelled render](hardware/scene/nmes_labelled.png), [exercise animation](hardware/scene/nmes_exercise.mp4), [Blender scene](hardware/scene/nmes_scene.blend) |

The schematic at the top of `hardware/` is Rev 0.1. The enclosure was designed around the Rev 0.2 board model. Physical fit and electrical safety are unverified.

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
