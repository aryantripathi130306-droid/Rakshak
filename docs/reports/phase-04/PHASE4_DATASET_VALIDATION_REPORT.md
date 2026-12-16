# RAKSHAK v3.0 — Phase 4 Dataset Validation Report

> [!NOTE]
> All seeded and tested records in this report are **synthetic test fixtures** created in isolated PostgreSQL test databases. They are not real investigative records.

## 1. Pre-Integration Database & Migration Validation

- **Active Database Engine**: PostgreSQL (`127.0.0.1:5432`) configured via `prisma/schema.postgresql.prisma` and `lib/prismaPg.ts`.
- **Authoritative Migration Runner**: `scripts/authoritative_migration_runner.mjs`
- **Fresh Isolated Initialization**: Verified on `rakshak_p4_1d9da0`, `rakshak_p4_cli_test`, and `rakshak_p4_browser`:
  - All `11` SQL migrations cryptographically verified and applied cleanly with `ON_ERROR_STOP=1`:
    1. `20261011_rls_tenant_isolation.sql`
    2. `20261024_access_grants.sql`
    3. `20261024_adversarial_rls_hardening.sql`
    4. `20261024_case_lifecycle.sql`
    5. `20261024_phase35_1_hardening.sql`
    6. `20261024_phase36_evidence_custody.sql`
    7. `20261024_phase36_1_custody_concurrency.sql`
    8. `20261024_phase36_2_custody_integrity.sql`
    9. `20261024_phase37_cross_case_intelligence.sql`
    10. `20261025_phase38_dossier_reporting.sql`
    11. `20261025_phase39_ocr_fact_extraction.sql`
  - Mandatory security baseline catalog validation passed: **31 tables, 20 RLS, 20 FORCE RLS, 21 policies**.
- **Production/Existing DB Protection**: No existing application database (`rakshak_demo`) was reset or truncated.

## 2. Dataset Inspection & Integrity Validation

| Check | Result | Notes |
|---|---|---|
| `./rakshak_demo_dataset/` presence | **MISSING** | External CSV/JSON bundle was not present in the workspace (`0` `.csv` files found). Documented honestly rather than fabricating CSVs. |
| Synthetic Fixture Source | **PASS** | `scripts/seed_demo.mjs` generates deterministic synthetic fixtures aligned with the existing PostgreSQL schema. |
| Evidence Binary Integrity | **PASS** | All `4` seeded evidence exhibits (`syn_whatsapp_chat.txt`, `syn_bank_statement.pdf`, `syn_screenshot.png`, `syn_mumbai_log.txt`) have real on-disk bytes, server-computed SHA-256 digests, and post-write storage verification. |
| Referential Integrity | **PASS** | All `Officer`, `Case`, `Evidence`, `CustodyEvent`, `CaseEntity`, `EntityLink`, and `TimelineEvent` records satisfy PostgreSQL foreign-key constraints and RLS policies. |
| Duplicate / Invalid Records | **PASS** | No duplicate identifiers or invalid references exist; repeated execution of `npm run seed:demo` is idempotent. |
