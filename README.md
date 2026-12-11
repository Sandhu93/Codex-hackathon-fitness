# ACL Rehab Motion Kit

## ACL Rehab Motion Kit is a sports rehabilitation prototype. It guides patients through home exercises after ACL surgery and shows their physiotherapist what happened, including when they had to stop.

**After ACL surgery, a lot of the work happens at home, where the physiotherapist can't see it. This prototype writes down what happened there.**

> **Prototype, not for use on patients.** The stimulation, the pulse readings and the wearable are all simulated.

https://github.com/user-attachments/assets/850078e7-c3be-408d-819c-66591f7ed586

*Blender concept animation showing the straight-leg raise. The wearable is simulated in the software demo.*

[Watch the full Blender exercise video (MP4)](hardware/scene/nmes_exercise.mp4)

## Why I built it

Within a year, two of my closest friends and a colleague tore their ACLs and had reconstruction surgery. I saw how hard physiotherapy could be at home. In the first few weeks, even a straight leg lift could be difficult. I wanted a home session that guides the patient through the exercises and leaves their physiotherapist and doctor an honest record of what happened between visits.

The concept pairs guided exercise with clinician-prescribed neuromuscular electrical stimulation (NMES), which the [Aspetar ACL rehabilitation guideline](https://www.aspetar.com/en/professionals/aspetar-clinical-guidelines/recommendations-on-rehabilitation-after-aclr) recommends early after surgery to support muscle activation. Whether this prototype improves recovery has not been tested.

## Try to break it

On Windows, double-click [START-PROTOTYPE.cmd](START-PROTOTYPE.cmd), or open [prototype/index.html](prototype/index.html) in a browser. No install, no server, no network.

1. As the patient, enter your pain, tick **Demo safety check cleared** and start. Then press **Lift pad A**. Both channels stop. Refit the pad and resume: you are back at level 1.
2. Press **Remove finger clip** mid-session. The session carries on and the unit says **Heart rate not available**.
3. Switch to **Doctor** and lower channel A's ceiling to 20 mA. Switch to **Physio** and publish the plan unchanged: it is refused until the current fits under the ceiling.

## The session worth reading is the one that stopped

<img src="docs/readme/phone-and-dashboard.jpg" alt="Android phone showing the patient plan beside a laptop showing the clinician’s session review" width="800">

*The Android demo on a phone alongside the clinician dashboard with a simulated session.*

The sample patient stopped after 3 of 10 squeezes with knee pain. A paper exercise sheet would show a blank. The dashboard shows where they stopped, at what level, and flags it for review. It does not decide what to do about it. The sample data is invented.

Open it with [START-DASHBOARD.cmd](START-DASHBOARD.cmd).

## What the patient sees

<img src="docs/design/android-11-squeeze.png" alt="Phone screen counting down a squeeze, with a large Stop button and a My knee hurts link" width="260">

One instruction, one countdown, a Stop button and **My knee hurts**. The Android mock lays native buttons over screen artwork from Figma, vibrates at the start of each squeeze, and counts tilt cycles with the phone's gravity sensor. [Build instructions](android-mock/README.md)

**Phone to physio:** run a session, tap **Save demo report file**, copy the JSON to a PC, and open it with **Add report** in the dashboard.

## Prototype architecture

```mermaid
flowchart LR
  Wearable["Simulated wearable"] --> Phone["Android patient app"]
  Phone --> Report["Session JSON export"]
  Report --> Dashboard["Offline clinician dashboard"]
  Dashboard --> Physio["Physiotherapist view"]
  Dashboard --> Doctor["Doctor view"]
```

The Android app exports a local report that the clinician imports into the dashboard. The browser simulator is a separate, self-contained demo. The local clinic API can be run separately. [Architecture and implementation notes](docs/architecture.md)

## What is real and what is not

| Part | Where it stands |
| --- | --- |
| Browser simulator and dashboard | Run offline. Their 10 automated tests pass |
| Android mock | Runs on a phone with a simulated unit. No Bluetooth, controls no stimulator |
| Heart rate, stimulation | Simulated |
| Knee angle, HRV | Not measured. Shown as **Not recorded** or unavailable |
| Circuit board | Designed. Never manufactured, simulated or bench tested |
| Enclosure | Print files exist. Never printed |

## Hardware concept

<img src="hardware/scene/nmes_labelled.png" alt="Wearable concept with the therapy unit, electrode pads, shin sensor, stop button and finger clip labelled" width="800">

<img src="hardware/enclosure/B_case/exploded_view.png" alt="Exploded view of the unit showing light pipe, Stop cap, lid, band, circuit board, battery, base and screws" width="700">

A two-channel board with an ESP32-S3 and a separate safety microcontroller, in a case that straps to the thigh.

### KiCad Rev 0.2

| Design file | Open or download |
| --- | --- |
| Schematic | [Schematic PDF](hardware/rev0.2/nmes_unit_schematic.pdf) · [KiCad schematic source](hardware/rev0.2/nmes_unit.kicad_sch) |
| PCB layout | [KiCad PCB source](hardware/rev0.2/nmes_unit.kicad_pcb) · [KiCad project](hardware/rev0.2/nmes_unit.kicad_pro) |
| 3D model | [Assembled PCB STEP](hardware/rev0.2/nmes_unit.step) · [Enclosure assembly STEP](hardware/enclosure/B_case/case_B_assembly.step) |

<img src="hardware/rev0.2/pcb_layout.png" alt="KiCad board layout showing the Rev 0.2 PCB routing, component footprints and antenna keep-out zone" width="700">

<img src="hardware/rev0.2/board_3d.png" alt="KiCad 3D render of the Rev 0.2 circuit board" width="700">

[Design notes](hardware/rev0.2/DESIGN_NOTES.md) · [Case files](hardware/enclosure/B_case/) · [Full animation](hardware/scene/nmes_exercise.mp4)

### Hardware design status

The Rev 0.2 board exists as a KiCad design. It has yet to be manufactured or bench-tested.

- The proposed high-voltage stage needs electrical safety review and bench validation.
- The enclosure includes a Stop button cap. The switch and its mounting still need to be selected.
- Most components still need final manufacturer part numbers.

Use [Rev 0.2](hardware/rev0.2/) for review. The older schematic at the top of `hardware/` has a known charger-input wiring fault.

## How it was built

- **I** chose the problem and prototype scope, reviewed the designs, and shaped the demo around what the care team needs to see. The demo shows a session that stopped early, so the physiotherapist can review the completed reps, the stop event, and the pain the patient reported.
- **Codex** implemented the Android mock, browser simulator, clinician dashboard, shared schemas, local API, and tests. It also helped draft the build brief, redesign the Figma screens, and produce the KiCad design, CadQuery enclosure, and Blender renders.

## For developers

<details>
<summary>Run the local clinic API (Windows, Node.js 24 LTS)</summary>

```powershell
$env:DEMO_CLINIC_PASSWORD = Read-Host 'Choose a local demo password (12–128 characters)'
./scripts/setup-local.ps1 -Seed
npm start
```

Setup installs dependencies, generates the Prisma client, applies the SQLite migrations and creates development keys when `server/.env` is absent. Seeded users are `demo-doctor` and `demo-physio` in clinic `ACL-DEMO`. The API listens at `http://127.0.0.1:4317`. Use synthetic data only.

In a second terminal, `npm run typecheck` and `npm test`.

</details>

<details>
<summary>Design and engineering documents</summary>

- [Architecture](docs/architecture.md)
- [Data model](docs/data-model.md)
- [BLE protocol draft](docs/ble-protocol.md)
- [Two-channel unit](docs/two-channel-unit.md)
- [Signed plans and encrypted reports](docs/file-formats.md)
- [Screen inventory](docs/design/screen-inventory.md)
- [Acceptance plan](docs/phase-0-acceptance.md)
- [API verification](docs/phase-1-evidence.md)
- [Toolchain](docs/toolchain.md)

</details>
