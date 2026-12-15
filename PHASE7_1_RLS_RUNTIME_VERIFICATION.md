# RAKSHAK v3.0 — Phase 7.1 PostgreSQL RLS Runtime Verification

## 1. Runtime Credentials & Connection Configuration Inspection
- **`.env`:** `DATABASE_URL="file:./dev.db"` (SQLite fallback)
- **`.env.example`:** Documents `DATABASE_URL` as `rakshak_app_user` and `MIGRATION_DATABASE_URL` as `rakshak_migrator` — **PASS**
- **`.env.local` (Local Workstation):** Currently still contains `DATABASE_URL="postgresql://postgres:***@127.0.0.1:5432/rakshak_demo"` — **PARTIAL PASS** (Code supports least-privilege runtime separation, but local `.env.local` was not switched to `rakshak_app_user` to avoid mutating the presentation demo DB).
- **Application Code (`app/`, `lib/`, `services/`):** `0` references to `MIGRATION_DATABASE_URL` or `rakshak_migrator`. `lib/prisma.ts` and `lib/prismaPg.ts` both use `PG_DATABASE_URL || DATABASE_URL`. Background OCR in `app/api/evidence/upload/route.ts` uses `withTenantContext(basePrisma, ...)` — **PASS**

## 2. Role & Policy Verification (Isolated `rakshak_p71_8387f8`)
- **`rakshak_app_user` (`pg_roles`):** `rolsuper: false`, `rolbypassrls: false`, `rolcanlogin: true` — **PASS**
- **Baseline Catalog:** `31` tables, `20` RLS-enabled, `20` `FORCE RLS`, `21` policies — **PASS**
- **Function Overloads (`pg_proc`):** `TENANT_FN_COUNT: 1` (`p_officer_id text, p_department_id text, p_session_token text`), 2-arg overload dropped — **PASS**

## 3. DML & Isolation Verification Under `rakshak_app_user`
- `SELECT` without tenant context: `0` rows (`APP_ROLE` fail-closed) — **PASS**
- Cross-dept `SELECT` (HTTP & direct): `0` Dept B rows leaked — **PASS**
- Cross-dept `UPDATE` / `DELETE`: `0` rows affected — **PASS**
- Cross-dept `INSERT`: rejected with `row-level security policy` violation — **PASS**
- Expired / Invalid token: rejected with `Access Denied: Invalid, expired, or non-existent session token` — **PASS**
