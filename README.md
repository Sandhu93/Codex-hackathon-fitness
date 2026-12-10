# ACL Rehab Software

**Prototype, not for use on patients.**

## Run the quick demo

Double-click `START-PROTOTYPE.cmd` on Windows or open [prototype/index.html](prototype/index.html) in your browser. This route starts without npm, PowerShell, a server, or a network connection.

1. Start in **Patient**. Enter starting pain, clear the demo check, and start the simulated session.
2. Try **Lift pad A** or **Lift pad B**. Both channels stop. Refit the pad, then choose **Resume at level 1**. Removing the finger clip leaves the session running and marks pulse unavailable.
3. After the session, enter finishing pain and save. **Physio** shows the completed report, including each recorded level and A/B current. **Doctor** edits the two ceilings. **Physio** publishes a plan with channel labels and separate current tables.

This is a standalone browser demo with synthetic output, accelerated timing, demo-role switching, and browser-local storage where available. Native Android and clinician-server integration remain separate. The quick demo leaves encrypted transfers and authenticated clinic access for the later integration path.

This repository plans an offline Android app, a responsive clinic web app, a local clinic server, and a simulated wearable. The phone imports a signed plan by QR and shares an encrypted report which a clinician uploads to the web app. The simulator generates labelled synthetic readings and activity events.

## Phase 0 review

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

The workspace implements the Phase 1 shared schemas and local API in `shared/` and `server/`. The Android app, web app, and simulator runtime are later phases. Run the Windows setup with package-registry access.

[Phase 1 evidence](docs/phase-1-evidence.md) records the checks that passed and the live API checks still pending.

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
