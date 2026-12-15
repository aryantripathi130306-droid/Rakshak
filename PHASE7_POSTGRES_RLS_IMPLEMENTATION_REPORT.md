# RAKSHAK v3.0 — Phase 7 PostgreSQL RLS Implementation Report

## 1. Connection Role Separation
- **Template (`.env.example`):** Separated runtime `DATABASE_URL` (`rakshak_app_user`, least-privilege `rolsuper = false, rolbypassrls = false`) from `MIGRATION_DATABASE_URL` (`rakshak_migrator`, used only for schema provisioning/migrations).
- **Verified Role Flags:** `rakshak_app_user` confirmed `rolsuper = false` and `rolbypassrls = false` via `pg_roles`.

## 2. Transaction-Bound Tenant Context (`lib/tenantContext.ts`, `lib/prisma.ts`, `lib/apiAuth.ts`)
- **`lib/tenantContext.ts`:**
  - Upgraded `withTenantContext(client, context, operation)` to require `{ officerId, departmentId, sessionToken }` and invoke the verified 3-argument `set_authenticated_tenant_context(officerId, departmentId, sessionToken)` inside `client.$transaction`.
  - Bound the active `Prisma.TransactionClient` into `AsyncLocalStorage` (`tenantTxStorage`) and always calls `clear_tenant_context()` in `finally`.
- **`lib/prisma.ts`:**
  - Exported `basePrisma` and wrapped `prisma` in a `Proxy` that routes all model queries and raw queries to `getActiveTenantTx()` when inside an active tenant transaction.
  - Added PostgreSQL `SAVEPOINT` / `RELEASE SAVEPOINT` / `ROLLBACK TO SAVEPOINT` handling for nested `prisma.$transaction(...)` calls inside an active request transaction.
- **`lib/apiAuth.ts`:**
  - Added `withRlsSession(request, handler)` which authenticates via `authenticateOfficer(request)`, resolves `{ officerId, departmentId, sessionToken }`, and executes the entire route handler inside `withTenantContext(basePrisma, ...)`.
  - Wrapped `58` tenant-scoped route files (`72` HTTP handlers) with `withRlsSession`.

## 3. Forward PostgreSQL Migration (`prisma/migrations_pg/20261213_phase7_rls_runtime_hardening.sql`)
- **Sequence `12`** registered in `scripts/authoritative_migration_runner.mjs` (SHA-256: `7db94726ed7f9484f2b8cbc29af75b81cdfb909d64003c22492c9ff5176b5b0e`, LF line endings).
- **Changes applied:**
  1. Dropped obsolete 2-argument `set_authenticated_tenant_context(TEXT, TEXT)` overload.
  2. Fixed UTC vs `TIMESTAMPTZ` expiry check: `"expiresAt" > (NOW() AT TIME ZONE 'UTC')` matching Prisma's UTC `TIMESTAMP(3) WITHOUT TIME ZONE` storage.
  3. Supported `SYS_ADMIN`/`ADMIN` with `departmentId IS NULL` after strict `Officer` + `OfficerSession` validation.
  4. Updated `Case` and `Evidence` `SELECT` policies to honor active, unexpired, non-revoked `AccessGrant` rows while keeping strict home-department `WITH CHECK` on writes.
  5. Updated `AuditLog` `SELECT` policy (`p_auditlog_select`) to permit verified platform admins and same-department officers under `rakshak_app_user`.
