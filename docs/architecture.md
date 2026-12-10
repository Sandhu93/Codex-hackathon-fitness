# Architecture

Status: Phase 0 proposal for approval. The product is a prototype, not for use on patients. All session output is simulated. Application code, production infrastructure, and hardware testing are later work.

## Components

| Location | Responsibility |
| --- | --- |
| `android/` | Patient app in Kotlin and Compose, Room storage, offline plan scan and verification, safety state machine, session capture, and encrypted report export through the Android share sheet. |
| `web/` | One React application for both clinic roles, responsive from 360 to 1440 px. It renders assignments, review, charts, reports, plan editing, and A4 print from server data. It delegates authorization to the API. |
| `server/` | Local Fastify API with typed relational persistence, authentication, clinic and patient authorization, clinical sign-off, QR issuance, report decryption, review, and audit. |
| `shared/` | Versioned JSON schemas, generated TypeScript types, and golden fixtures for Kotlin and TypeScript. |
| `docs/` | Design references, versioned wire and file contracts, data model, and test and setup evidence. |

Run a local SQLite database and serve the web application and API on one origin. In development, Vite forwards `/api` to Fastify. Windows setup uses the Node installer, the Gradle wrapper, and the Android SDK. The prototype uses no Docker or managed cloud service. The phone needs neither an account nor an internet connection to run the simulated session, scan a plan, or write the report file.

## Plan and report round trip

1. A clinician signs in to the web app and selects an assigned patient by code. The doctor records limits. A named clinic user records consent with the applicable notice version. The physio creates a plan inside the limits.
2. The doctor signs off the first plan. The server records the doctor, time, plan version, and hash as a clinical decision. Separately, the server checks current limits and consent before using its Ed25519 key to issue a signed QR code.
3. On the first scan, the physio checks the code on both screens in person, creates the PIN on the phone, and confirms the patient binding. Preview before PIN shows levels. The clinician view after PIN can show mA. The phone verifies the signature, identity, issue and expiry dates, and version offline.
4. The phone uses the signed plan as its immutable base. PIN-protected overrides are constrained by the signed ranges, the direction allowed for that field, mandatory firmware capability limits reported by the simulator, and doctor limits. They remain distinct records. Importing a new plan clears the active override set and preserves historical session snapshots.
5. The phone records the session locally and encrypts the report to the clinic server public key. The patient selects WhatsApp or email from the system share menu. A clinician uploads the file, and the server validates it, checks consent and patient access, and updates clinic views. It retains the canonical stored copy when a conflicting upload arrives.
6. Later changes inside current doctor limits get a new signed QR and stay in the doctor's review queue until reviewed. A tighter limit invalidates issuance for any plan outside it. If the last report used an older limit revision that predates the tightening, the dashboard shows **Phone not updated: contact the patient**. This compares last reported data with the clinic record. The phone receives revised limits at the next accepted scan.

Plan time policy uses UTC instants, clinic-configured provisional 14-day validity, a warning starting three days before expiry, and the permitted provisional 14-day leg-lifts-only grace from expiry. The app validates time and eligibility at session admission and preserves the admitted session through its planned flow. A clock rollback is treated as expired. If the clock cannot establish whether grace is still open, the conservative draft is to require clock correction or a new plan. Admission never bypasses the stop interlocks. A completed session keeps a snapshot of the plan and overrides it used.

## Android boundaries

- Compose owns navigation, permissions, accessible controls, large-font support, visual cues, sound and vibration. The session state machine owns practice eligibility, start, countdown, completion, and stop reasons. An Android foreground service keeps capture and elapsed time while an Android session is running. The stimulation state goes to off on screen lock or backgrounding, and recovery never resumes without patient action.
- `UnitTransport` defines one connection, capability reports and timestamped streams. An Android simulator implementation exercises connection and safety paths. A later GATT adapter can cover discovery and read-only telemetry within a separate integration scope. The prototype app has no physical stimulation command path. It refuses hardware that reports `provisional=true` and any unit lacking required capability fields.
- The app validates the entire level table against the connected simulator's capabilities before enabling stimulation, then checks both envelopes for every simulated output request. The simulator independently enforces its limits and heartbeat watchdog. A single idempotent stop event latches output off. Required stream freshness, pad contact, reported battery state, button, disconnect, app state, back navigation, and expiry admission have distinct test cases. Heart-rate loss only marks its metric unavailable.
- Recording appends events and persists session snapshots. Counters and monotonic elapsed times align motion, contractions, stop events and heart data. Room stores explicit gaps. The phone and web compute summary numbers from equivalent fixtures. Manual and simulated measurements carry different provenance.
- Weekly pull test: check doctor permission before opening. The two voluntary readings are typed. PIN and stimulation eligibility are required for the optional simulated pulse-only action. A completed test can store a separately classified reading. Skipping or interruption leaves the reading missing and never increments training.
- CameraX feeds the bundled QR-only scanner in process. Plan verification and parsing are separate from rendering. The PIN is an offline edit gate, with a salted verifier and attempt throttling. The app stores a random install ID and uses platform-backed local key storage for application secrets. Rebinding checks the PIN, confirms data clearing, and creates a new install identity.

## Web and API boundaries

The client sends requests with an opaque session cookie. The server hashes passwords, rate-limits login, and checks origin or CSRF protection for writes. Set `HttpOnly`, `SameSite` and production `Secure` cookie policy. Local plain HTTP binds to loopback. Deploy over HTTPS before network access. Validate bodies, parameters and decrypted payloads with shared schemas, cap requests before parsing, and enforce object-level authorization using clinic membership and patient assignments throughout.

| API area | Example endpoints |
| --- | --- |
| Authentication | `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/me` |
| Patients, consent | `GET /api/v1/patients`, `POST /api/v1/patients`, `POST /api/v1/patients/:id/consent`, consent withdrawal |
| Limits and plans | limit write, immutable plan revision creation, first sign-off, subsequent review, QR issuance |
| Reports | assigned-patient upload, session and conflict detail, practice and test summaries |
| Review | appraisable flag list, clinic flag rule edits, notes, audit history |

Phase 1 exposes schemas and API with seeded records and tests. Phase 2 connects responsive web views and print. Phase 3 proves the Android simulator flow and deliberate stop recovery. Phase 4 verifies cross-runtime signing, QR, encryption, share and upload with exact dashboard parity. Phase 5 adds the simulator-only movement-triggered mode if explicitly allowed in the doctor's limits and exercises accessibility and clean-PC setup. Each phase ends with evidence and a review gate.

Treat every clinic record as sensitive even when identified by code. Storage should remain local with restricted access. Keep generated keys, secrets, the development database, and report exports outside version control. Before any real patient data or hosting in India, secure appropriate legal advice on applicable data protection obligations, along with the prototype's stated electrical, regulatory and ethics approvals.

## Measurement proposal

Align thigh and shin samples on monotonic device time. For each unit, use gravity in the sensor's local frame and project it onto that segment's calibrated movement plane. Store the straight reference and a consistent flexion sign in calibration. Compute each signed tilt relative to its reference, unwrap within the observed motion range, then subtract the thigh and shin tilts with the calibrated sign. Absolute heading is unused. Missing, stale, or unusable input yields an unavailable angle. Where the slow bend fails to establish a plane for either segment, ask for recalibration and mark the angle unavailable. Verify against synthetic hinge fixtures, including one with independent heading drift. The method needs further evidence under dynamic acceleration, strap rotation, or movement outside the calibrated plane.

Count a lift from the thigh angle using separate rise and return thresholds. Track knee flexion relative to the start of that lift and report the largest valid departure in the flexion direction. The shared fixtures pin threshold and window behavior before parity tests. Use the same recorded events for the phone and web summary. Keep measured values and completeness together so data loss does not imply poor movement.

Use quality-eligible beat intervals from the resting windows to calculate RMSSD. The signal-quality rules must be explicit and tested on simulator fixtures. A missing or poor-quality window gives an unavailable result. Heart measurements are independent of patient-reported pain.
