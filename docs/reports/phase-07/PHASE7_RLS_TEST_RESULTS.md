# RAKSHAK v3.0 — Phase 7 RLS Test Results

All tests ran against freshly provisioned isolated PostgreSQL databases with all `12` authoritative migrations applied (`31` tables, `20` RLS-enabled, `20` `FORCE RLS`, `21` policies) and the Next.js 16.5.1 production server (`next start`) connected as **`rakshak_app_user`** (`rolsuper = false`, `rolbypassrls = false`).

## Test Matrix (`tests/phase7.security.test.mjs`)

| Test Case | Target / Scenario | Result | Observed Evidence |
| --- | --- | --- | --- |
| 1. Role privileges | `rakshak_app_user` in `pg_roles` | **PASS** | `rolsuper: false`, `rolbypassrls: false` |
| 2. Missing context | `appPrisma.case.findMany()` without `withTenantContext` | **PASS** | Returned `0` rows (fail-closed) |
| 3. UTC / DST session expiry | `+1h` session under `Asia/Kolkata`, `America/New_York`, `UTC` | **PASS** | Returned `2` Dept A cases in all 3 timezones |
| 4. Expired session | `-1h` `OfficerSession.expiresAt` | **PASS** | Rejected with `Invalid, expired, or non-existent session token` |
| 5. Cross-dept `SELECT` | Dept A HTTP `GET /api/cases`, `/api/evidence`, `/api/evidence/[id]/custody`, `/api/facts/[id]` | **PASS** | `0` Dept B records returned; direct cross-dept IDs returned `403`/`404` |
| 6. Cross-dept `UPDATE` / `DELETE` | `rakshak_app_user` in Dept A targeting Dept B `Case` | **PASS** | `upd: 0, del: 0` |
| 7. Cross-dept `INSERT` | `rakshak_app_user` in Dept A inserting `Case` with `departmentId = deptB` | **PASS** | Blocked with PostgreSQL `row-level security policy` violation |
| 8. Concurrent requests & pool reuse | Parallel `GET /api/cases` for Dept A & Dept B | **PASS** | Each response contained strictly its own department's cases |
| 9. Browser verification (`http://localhost:3028`) | `SYN-DL-INV` signed in under `rakshak_app_user` on `rakshak_p7_browser_test` | **PASS** | Dashboard (`2` cases), Cases (`SYN-DL-2026-001`, `002`), Evidence (`3` items + Chain of Custody), Graph (`1` link), Reports (`0` console errors; `SYN-MH-2026-001` never leaked) |
