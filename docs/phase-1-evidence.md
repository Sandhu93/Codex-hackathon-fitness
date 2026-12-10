# Phase 1 evidence

## Implementation

The workspace contains shared Draft 7 schemas and TypeScript types, Prisma models and SQLite migrations, and a Fastify API for clinic login, assigned patient access, consent, independent A/B doctor current limits, plans and clinical sign-off, signed QR issuance, encrypted report admission, session retrieval, review flags, notes, and audit history. The two-channel contract preserves one patient strength level and separate currents in clinician data. Hosted services, Android, the web UI, and simulator runtime are later work.

Both clinic roles can create a coded prototype patient and are assigned to the patient they create. Additional assignments are provisioned in SQLite in this phase. The doctor edits clinic-wide flag rules. This role choice follows the redesigned doctor screen and can be revised if requested. The last report's plan version and later tightening warning are returned with the plan list.

## Checks run

| Command or check | Result |
| --- | --- |
| `node --test scripts/development-keys.test.mjs shared/test/schemas.test.ts server/test/policy.test.ts server/test/migration.test.ts server/test/review-policy.test.ts server/test/domain-policy.test.ts` | 21 tests passed, 0 failed. Includes the per-channel limit and override cases, the interrupted pull-test result, the clinic access and consent policy, flag defaults, and key behavior. |
| `node --check` over the implemented TypeScript and JavaScript source and tests | 35 source and test files passed. Native syntax checks do not substitute for TypeScript checking. |
| Load both SQL migrations into an in-memory SQLite database | 18 tables. `integrity_check` returned `ok`, `foreign_key_check` returned no rows, and a cross-clinic note insert was refused. |
| `node server/src/backup.ts` on a temporary synthetic SQLite database | Backup created; the copied fixture row matched. |
| `npm install --fetch-retries=0 --fetch-timeout=6000 --no-audit --no-fund` | Exit 1 with `ENOTFOUND registry.npmjs.org`. No dependency lockfile was generated. |
| Android and dashboard PNG validation | 42 valid files, including all 38 original frames and four approval images. |

## Phase gate

Fastify integration tests for authentication, assigned-patient and clinic isolation, per-channel limits, signing and consent, report decryption, repeat uploads, and conflicts are checked in. The registry error prevented installing packages, generating the Prisma client, running those tests, or proving a live API call from this environment. Run the [Windows setup](../README.md#run-the-local-api-on-windows), then run the live smoke test, TypeScript typecheck, and full test suite. Phase 1 remains unverified until these pass.

Real Android QR scanning, Android-to-Node cryptography, hardware, simulator behavior, app rendering, and the dashboard remain untested by this phase.
