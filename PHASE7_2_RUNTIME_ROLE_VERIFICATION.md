# RAKSHAK v3.0 — Phase 7.2 Runtime Role Verification

## 1. Least-Privilege Runtime Role (`rakshak_app_user`)
Verified against PostgreSQL `pg_roles` on both `rakshak_demo` (`validateSecurityBaseline`) and isolated `rakshak_p7_831531` (`tests/phase7.security.test.mjs`):
- **`rolname`:** `rakshak_app_user`
- **`rolsuper`:** `false` (`f`)
- **`rolbypassrls`:** `false` (`f`)
- **`rolcreaterole`:** `false` (`f`)
- **`rolcreatedb`:** `false` (`f`)
- **`rolcanlogin`:** `true`
- **AuditLog Immutability:** `rakshak_app_user` has `0` `UPDATE` or `DELETE` privileges on `"AuditLog"` (`validateSecurityBaseline` check 6 passed).

## 2. Separation from Migration Role
- `.env.local` runtime `DATABASE_URL` connects exclusively as `rakshak_app_user`.
- `MIGRATION_DATABASE_URL` is stored separately and referenced only by `scripts/authoritative_migration_runner.mjs` (never imported or read by `app/`, `lib/`, or `services/`).
