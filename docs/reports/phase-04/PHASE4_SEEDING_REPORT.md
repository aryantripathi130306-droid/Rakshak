# RAKSHAK v3.0 — Phase 4 Seeding Report

> [!NOTE]
> All seeded data is strictly synthetic (`SYNTHETIC_DEMO_DATASET`) and segregated to isolated local/test databases.

## 1. Seeding Implementation

- **Command**: `npm run seed:demo` -> `node --import ./tests/register-paths.mjs scripts/seed_demo.mjs` ([package.json](file:///e:/Rakshak/package.json#L14))
- **Script**: [scripts/seed_demo.mjs](file:///e:/Rakshak/scripts/seed_demo.mjs)
- **CLI Path Alias Fix**: Initial direct CLI testing of `npm run seed:demo` failed with `ERR_MODULE_NOT_FOUND: Cannot find package '@/lib'` imported from `services/timelineService.ts`. Updated `"seed:demo"` in `package.json` to pass `--import ./tests/register-paths.mjs`, resolving `@/*` cleanly.

## 2. Security & Safety Guards Verified

Executed against isolated database `rakshak_p4_cli_test`:

| Guard Condition | Command / Env | Observed Output | Exit Code |
|---|---|---|---|
| Missing `ALLOW_DEMO_SEED=true` | `cmd /c npm run seed:demo` | `FATAL: SAFETY ABORT: Explicit ALLOW_DEMO_SEED=true environment permission is required.` | `1` |
| `NODE_ENV=production` | `ALLOW_DEMO_SEED=true`, `NODE_ENV=production` | `FATAL: SAFETY ABORT: Synthetic demo seeding is strictly prohibited when NODE_ENV=production.` | `1` |
| Non-demo/non-test DB target | Tested in `tests/phase4.e2e.test.mjs` | Refuses any database name without `demo`/`test`/`p4`/`phase`/`rakshak_e2e` allowlisted patterns | Thrown / Rejected |
| Secret redaction | Logged connection string | `postgresql://postgres:********@127.0.0.1:5432/rakshak_p4_cli_test` | Pass |
| Credential preservation | `prisma.officer.upsert({ update: {} })` | Existing officer `passwordHash` and `status` are never overwritten | Pass |

## 3. Idempotency Verification (Double-Run Results)

Executed `npm run seed:demo` twice consecutively against `rakshak_p4_cli_test` with `ALLOW_DEMO_SEED=true` and `NODE_ENV=development`:

- **Run 1 Output**:
  `✓ Synthetic demo seeding complete: {"departments":2,"officers":4,"cases":3,"evidence":4,"custodyEvents":4,"caseEntities":7,"entityLinks":2,"timelineEvents":2}`
- **Run 2 Output**:
  `✓ Synthetic demo seeding complete: {"departments":2,"officers":4,"cases":3,"evidence":4,"custodyEvents":4,"caseEntities":7,"entityLinks":2,"timelineEvents":2}`

No duplicate cases, departments, officers, evidence exhibits, custody events, entities, entity links, or timeline events were created on the second run.
