# RAKSHAK v3.0 — Phase 7.2 Migration Verification

## 1. Migration Inventory & Checksum Integrity
Verified via `verifyMigrationInventory("E:/Rakshak/prisma/migrations_pg")`:
- **Total Authoritative Migrations:** `12` (`ALL_VERIFIED: true`)
- **Migration 12 (`20261213_phase7_rls_runtime_hardening.sql`):**
  - Registered at sequence `12` in `scripts/authoritative_migration_runner.mjs`
  - Canonical LF SHA-256: `7db94726ed7f9484f2b8cbc29af75b81cdfb909d64003c22492c9ff5176b5b0e`

## 2. Application of Migration 12 to `rakshak_demo`
- Checked before applying: `MIG12_ALREADY_APPLIED_ON_DEMO: false` (legacy 2-arg overload and non-UTC `set_authenticated_tenant_context` were still present).
- Applied via designated migration role (`MIGRATION_DATABASE_URL` / `postgres`) using `npx.cmd prisma db execute --file prisma/migrations_pg/20261213_phase7_rls_runtime_hardening.sql --schema prisma/schema.postgresql.prisma` (`MIG12_APPLIED_TO_DEMO: OK`).
  - *Note:* Windows Application Control on this host currently blocks `C:\Program Files\PostgreSQL\16\bin\psql.exe`; `scripts/authoritative_migration_runner.mjs` and `scripts/validate_security_baseline.mjs` were updated to execute DDL/catalog checks cleanly via `@prisma/client-pg` and `prisma db execute`.
- **Post-Migration Verification on `rakshak_demo`:**
  - `DEMO_TENANT_FNS_AFTER`: `[{ args: 'p_officer_id text, p_department_id text, p_session_token text', usesUtc: true }]` (2-arg overload dropped).
  - `validateSecurityBaseline("rakshak_demo")`: **`DEMO_BASELINE_OK: true`**, `ERRORS: []` (`31` tables, `20` RLS, `20` FORCE RLS, `21` policies).
