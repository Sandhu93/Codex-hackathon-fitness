# Data model

Status: Phase 0 proposal for approval. Server records are clinic-scoped. The Android database is a separate offline store for one bound patient. Wire field names and encryption details live in the [BLE protocol](ble-protocol.md), plan-code draft, and report-format draft.

## Server tables

| Table | Important fields and invariant |
| --- | --- |
| `clinics` | ID, name, timezone, configured plan validity and grace settings. Time zone is used for clinic interpretation and date labels. Signed instant comparisons use UTC. |
| `users`, `clinic_memberships`, `membership_roles`, `auth_sessions` | User ID, login, password verifier, clinic membership, assigned doctor and/or physio roles, hashed or otherwise securely stored opaque session identifier, expiry, revocation. A role selector never grants permission. |
| `patients`, `patient_assignments` | Internal ID and clinic-local patient code, unique on clinic plus code. Assigned clinic user and access role. No patient name, date of birth, phone number, or other direct identifier. |
| `consent_records` | Clinic and patient IDs, recorded-by user, consent giver category (patient or parent/guardian), adult/under-18 band, notice version and language, date and method. Store withdrawal as a separate referenced event with actor/time. An active record is required for QR issuance and every upload attempt. |
| `limit_revisions` | Immutable version, prior revision, doctor user, recorded time, stimulation allowed, knee-bend limit, leg-lifts allowed, pull-test allowed, pulse during lifts allowed, top level, maximum current in mA, instruction and review metadata. Add or tighten by appending a new row. |
| `plan_revisions` | Immutable version and hash, referenced limit revision, physio author, mode, plan fields, level table, signed override intervals, weekly target, plan issuance and expiry policy. Versions increase per patient, including when reissuing with materially changed signed fields. |
| `clinical_sign_offs` | First plan revision and hash, doctor user and sign-off time, immutable. Independent of the cryptographic QR signature. |
| `plan_reviews` | Reviewed plan version, reviewing doctor, time, and optional note. A reviewed later revision stays distinct from the first clinical sign-off. |
| `plan_issuances` | Patient, revision, signing key ID, signed canonical payload hash, issued/expiry timestamps and actor. The API checks effective consent, clinical sign-off, and latest limits before issuing. |
| `patient_installs` | Patient, random install ID, first-seen report ID and date, last seen, and review marker. A distinct new ID creates a review flag. Store the first observed ID without an unnecessary subsequent-install warning. |
| `reports`, `report_conflicts` | Patient, session UUID, canonical decrypted content hash, schema and app/unit versions, plan revision, install ID, `simulated`, authenticated uploader, receive time, and canonical report data. Conflicts store the bounded, validated candidate for an authorized compare action plus its hash. |
| `sessions`, `session_events`, `strength_measurements` | Projections for dashboard queries from immutable accepted reports. Session interval and original timezone, type, status and stop reason, summary and completeness. Events include timestamps and sequence, group (training, test, pain, pad, sensor, safety), availability and payload. Strength keeps test type, leg, source, kg and eligible comparable denominator. |
| `flag_rule_revisions`, `review_flags` | Clinic rule version and edit actor, patient and evidence, rule and effective thresholds, raised time and review state. Keep observed values and separate manual review from treatment decisions. Missing data is never zero. |
| `notes`, `audit_events` | Patient-bound notes with actor and time. Audit entries contain event ID, actor, role, timestamp, object identifiers, before/after hashes or safe keyed changes and reason. Limit access to role-appropriate patient records and avoid credentials, signing material, and full report content in log entries. |

Where writes race, re-read current limit revision and consent in the same transaction as the dependent operation. Use a unique key for clinic plus session UUID and enforce the stored patient association. Compare the canonical plaintext hash, independent of ciphertext randomness. An identical upload for the same patient returns the accepted report summary. A different hash for the same patient creates an immutable conflict and leaves the first record and projections intact. Check assignment, patient identity, and consent before revealing existence or conflict details. Use composite clinic-and-object foreign keys where the selected ORM permits them, and repeat the filters in relational queries.

## Android tables

| Table | Important fields and invariant |
| --- | --- |
| `binding`, `clock_high_water` | One bound patient code and random install ID, platform-protected PIN verifier metadata, latest trusted observed instant. Verify first scan out of band with the physio. Refuse a different patient code. A deliberate PIN-authorized rebind clears local patient data and changes install identity. |
| `signed_plans`, `active_plan` | Original verified payload and signature, signed ranges, version, hash, issue/expiry dates and referenced limits. An atomic active-plan update rejects rollback and resets active overrides. |
| `phone_overrides` | Base plan version, field, previous value, new value, UTC instant, source `physio PIN`. Only permitted fields and directions are recorded. Session snapshots retain effective changes after plan replacement. |
| `local_sessions`, `local_events` | UUID, app and unit versions, active plan and override references, simulated flag, event sequence and monotonic time, start and end instants and time zone, status, and stop reason. Record safety, pain, output and pad phases, received sensor data and gaps with their capture quality. |
| `local_strength`, `local_exports` | Optional readings from each voluntary test, optional separately identified pulse-only test, source and timestamp. Keep export schema version and status. Sharing starts only when report generation succeeds. |

Use migrations and store migration fixtures. Use epoch milliseconds or ISO UTC instants consistently at boundaries and preserve the source time-zone identifier for reports. Express cross-platform measured values as documented units with explicit nullable fields and reject unknown enum values in strict inputs. A missing report or sample does not imply that the patient skipped the exercise or that the device measured zero.

## SQLite to PostgreSQL

Use application-level UUIDs, ordinary foreign keys and uniqueness constraints, and portable application-level types. Isolate database queries to repository modules while keeping policy in shared server services. Create and test a distinct PostgreSQL schema and migrations, then copy from a consistent SQLite backup into staging. Compare record counts, foreign-key integrity, UTC interpretation, report hashes, and role access before pointing the app at the new database. Archive the SQLite data and never run the development seed against a patient database.
