# RAKSHAK v3.0 — Phase 6 PostgreSQL RLS Audit

## 1. Catalog & Role Verification (`rakshak_demo` & Isolated `rakshak_p6_rls_audit`)
- **Tables in `public` schema:** `31` total
- **RLS-Enabled Tables:** `20` (`FORCE ROW LEVEL SECURITY`: `20`)
- **Policies:** `21` (`AuditLog` has `p_auditlog_insert` and `p_auditlog_select`; 19 other RLS-enabled tables have 1 `ALL` policy each)
- **Tables WITHOUT RLS (`11`):** `CaseCluster`, `ChatTranslation`, `ClusterMembership`, `Department`, `EvidenceLegalMapping`, `LegalProvision`, `Officer`, `OfficerSession`, `PilotFeedback`, `ScheduledReport`, `Transcription`
- **Roles:**
  - `postgres`: `rolsuper = true`, `rolbypassrls = true`, `rolcanlogin = true`
  - `rakshak_app_user`: `rolsuper = false`, `rolbypassrls = false`, `rolcanlogin = true`
  - `rakshak_admin_user`: `rolsuper = false`, `rolbypassrls = false`, `rolcanlogin = true`
  - `rakshak_migrator`: `rolsuper = false`, `rolbypassrls = false`, `rolcanlogin = true`
  - `rakshak_admin_role`: `rolsuper = false`, `rolbypassrls = false`, `rolcanlogin = false`

## 2. Live Isolated RLS Test Results (`rakshak_p6_rls_audit`)
Executed against a freshly migrated isolated PostgreSQL database (`authoritative_migration_runner.mjs`):
1. `postgres` (no tenant context): returned `["case_a", "case_b"]` — **bypasses all RLS**.
2. `rakshak_app_user` (no tenant context): returned `[]` — **fail-closed**.
3. `rakshak_app_user` + `set_authenticated_tenant_context('off_a', 'dept_a', 'tok_a_valid')`: returned `["case_a"]` only.
4. `rakshak_app_user` cross-dept `UPDATE` / `DELETE` on `case_b`: `{"upd": 0, "del": 0}`.
5. `rakshak_app_user` cross-dept `INSERT` into `dept_b`: blocked (`42501` RLS violation).
6. `rakshak_app_user` + legacy 2-arg `set_authenticated_tenant_context('off_a', 'dept_a')` (which `lib/tenantContext.ts` calls): returned `[]` (broken under Phase 34.1 `get_verified_department_id()`).
7. **Timezone Bug Observed:** `OfficerSession.expiresAt` set to `+1h` failed `set_authenticated_tenant_context` with `Access Denied: Invalid, expired, or non-existent session token` while `+24h` succeeded, because `"expiresAt" > NOW()` in `20261024_adversarial_rls_hardening.sql:71` compares `TIMESTAMP(3)` (UTC) against `TIMESTAMPTZ` in local IST (`+05:30`).

---

## 3. Detailed Findings

### RLS-01: Runtime Application Connects as Superuser `postgres` and Never Establishes Tenant Context
- **Classification:** `NEW FINDING` (Critical Architectural Gap)
- **Category:** PostgreSQL RLS & Multi-Tenant Isolation
- **Severity:** Critical
- **Affected file:** `.env.local`, `lib/tenantContext.ts`, all `app/api/**/route.ts`
- **Affected function:** `withTenantContext` (`lib/tenantContext.ts:22-51`)
- **Exact code location:** `.env.local` (`DATABASE_URL="postgresql://postgres:***@127.0.0.1:5432/rakshak_demo"`); `lib/tenantContext.ts:36`
- **Original claim:** 20 RLS-enabled tables, 20 FORCE RLS declarations, and 21 policies enforce database-level tenant isolation.
- **Actual implementation:**
  1. `.env.local` connects as `postgres` (`rolsuper = true, rolbypassrls = true`), which bypasses all RLS/FORCE RLS.
  2. **Zero** API routes or services call `withTenantContext()` (`lib/tenantContext.ts` is unused in `app/` and `services/`).
  3. Even if called, `lib/tenantContext.ts:36` invokes the obsolete **2-argument** overload `set_authenticated_tenant_context(officerId, departmentId)`, which does not populate `private_auth.session_context` and yields `0` rows under `rakshak_app_user`.
- **Verification method:** Live PostgreSQL catalog + isolated `rakshak_p6_rls_audit` test + repo-wide search.
- **Observed result:** RLS works at the SQL layer under `rakshak_app_user` + 3-arg function, but is completely inactive in the live Next.js application.
- **Root cause:** Runtime switched to `postgres` superuser and routes rely solely on Prisma JS-level `where` filters without calling `withTenantContext`.
- **Technical impact:** Any missing JS `where` filter (such as `GET /api/evidence?caseId=...` or `GET /api/reports/analytics`) leaks cross-department data directly from PostgreSQL.
- **Recommended correction:** Update `withTenantContext` to pass the 3rd `sessionToken` argument, wire `withTenantContext` into API routes, and run runtime traffic as `rakshak_app_user`.
- **Required regression test:** Execute API integration tests under `rakshak_app_user` and assert cross-department reads/writes fail closed at PostgreSQL layer.

### RLS-02: Timezone Mismatch in `set_authenticated_tenant_context` Session Expiry Check
- **Classification:** `NEW FINDING`
- **Category:** PostgreSQL RLS Function
- **Severity:** High
- **Affected file:** `prisma/migrations_pg/20261024_adversarial_rls_hardening.sql`
- **Affected function:** `set_authenticated_tenant_context(text, text, text)`
- **Exact code location:** `prisma/migrations_pg/20261024_adversarial_rls_hardening.sql:71`
- **Original claim:** Session validation checks `"expiresAt" > NOW()`.
- **Actual implementation:** `OfficerSession.expiresAt` is `TIMESTAMP(3) WITHOUT TIME ZONE` (stored in UTC by Prisma), while `NOW()` returns `TIMESTAMPTZ` in the PostgreSQL server/session timezone (`+05:30` IST).
- **Verification method:** Live test in `rakshak_p6_rls_audit` with `+1h` vs `+24h` `expiresAt`.
- **Observed result:** `+1h` session rejected as expired; `+24h` accepted.
- **Root cause:** Implicit cast between `TIMESTAMP` and `TIMESTAMPTZ`.
- **Technical impact:** Under non-UTC PostgreSQL timezones, valid sessions with `SESSION_TTL_HOURS <= 5` are rejected by RLS context setup.
- **Recommended correction:** Compare `"expiresAt" > (NOW() AT TIME ZONE 'UTC')` in a new forward migration.
- **Required regression test:** Test `set_authenticated_tenant_context` with `SET TIME ZONE 'Asia/Kolkata'` and a `+1h` session.
