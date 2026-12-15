# RAKSHAK v3.0 — Phase 7 Merge Readiness Report

## Final Decision: **CONDITIONAL GO**

`fix/rakshak-phase7-critical-security` is technically verified (zero regressions, zero secret leaks, zero merge conflicts against its base `a4e8a54bb66f3f3228798e05733fe64301fa21e3`), but **must be cleanly committed first** with explicit file exclusions (`prisma/dev.db`, `.env.local`, `.agents/`, `skills-lock.json`, `uploads/`) and LF preservation on `prisma/migrations_pg/*.sql` before merging.

---

## 1. Git Status & Uncommitted Changes
- **Current Branch:** `fix/rakshak-phase7-critical-security`
- **Base / HEAD Commit:** `a4e8a54bb66f3f3228798e05733fe64301fa21e3` (`chore(deps): upgrade next to 16.5.1 and dompurify to 3.5.1`)
- **Staged Files (`git diff --cached --name-only`):** `0`
- **Uncommitted Tracked Modifications (`68` total):**
  - `67` Phase 7/7.2 source, script, and config files (`+961 / -391` lines across `.env.example`, `58` `app/api/**/route.ts` files, `lib/apiAuth.ts`, `lib/entityReview.ts`, `lib/ocrPipeline.ts`, `lib/prisma.ts`, `lib/tenantContext.ts`, `scripts/authoritative_migration_runner.mjs`, `scripts/validate_security_baseline.mjs`, `services/clusterService.ts`)
  - `1` local runtime artifact that **must NOT be committed**: `M prisma/dev.db`
- **Untracked Files to Stage vs Exclude:**
  - **Stage:** `prisma/migrations_pg/20261213_phase7_rls_runtime_hardening.sql`, `tests/phase7.security.test.mjs`, and Phase 5.2 / Phase 6 / Phase 7 / 7.1 / 7.2 `.md` reports (as desired by release policy)
  - **Exclude:** `.env.local`, `.agents/skills/gravitas/`, `skills-lock.json`, `uploads/synthetic_demo_presentation/`

## 2. Branch Comparison & Changed File Summary
Compared against base commit `a4e8a54bb66f3f3228798e05733fe64301fa21e3`:
- **API Authorization & Access Control (`app/api/**`, `lib/entityReview.ts`, `services/clusterService.ts`):**
  - Secured `POST /api/clusters` (`authenticateOfficer`, `ACTIVE`, `case:edit`/`case:write`, per-case `canAccessCaseAsync`, `$transaction`).
  - Secured `GET`/`POST /api/evidence/[id]/custody` (`requireEvidenceAccess`, `405` preserved on `PUT`/`PATCH`/`DELETE`).
  - Removed `if (auth && auth.officer)` bypasses in `GET /api/evidence/[id]/facts` and `GET /api/facts/[id]`.
  - Composed `caseId` + `getDepartmentScopeFilter` via `AND` and scoped `groupBy` in `GET /api/evidence`.
  - Enforced `canAccessCaseAsync` in `submitEntityLinkReview()` (`lib/entityReview.ts`).
  - Added `caseId` to `getClusterTimeline()` and failed closed in `GET /api/clusters/[clusterId]/timeline`.
  - Scoped `GET /api/reports/analytics` to department records and removed hardcoded numeric fallbacks.
  - Scoped `GET`/`POST /api/audit/export` by department, enforced `audit:export`, validated format, and removed fake `"103.45.67.89"` IP fallback.
- **PostgreSQL RLS Runtime (`lib/tenantContext.ts`, `lib/prisma.ts`, `lib/apiAuth.ts`, `58` route files, `app/api/evidence/upload/route.ts`):**
  - Updated `withTenantContext()` to require `{ officerId, departmentId, sessionToken }` and call 3-arg `set_authenticated_tenant_context`.
  - Added `AsyncLocalStorage`-backed `prisma` `Proxy` in `lib/prisma.ts` with nested `SAVEPOINT` / `ROLLBACK TO SAVEPOINT` support.
  - Added `withRlsSession()` in `lib/apiAuth.ts` and wrapped `58` tenant-scoped route files (`72` handlers), plus background OCR in `app/api/evidence/upload/route.ts`.
  - Updated `lib/ocrPipeline.ts` to record OCR custody events via `appendCustodyEventAsync` instead of hardcoded `sequenceNumber: 1`.
- **Migration & Baseline Tooling (`prisma/migrations_pg/20261213_phase7_rls_runtime_hardening.sql`, `scripts/authoritative_migration_runner.mjs`, `scripts/validate_security_baseline.mjs`, `.env.example`):**
  - Added Migration 12 (LF-only, UTC-safe `"expiresAt" > (NOW() AT TIME ZONE 'UTC')`, dropped 2-arg setter, `AccessGrant` & `AuditLog` RLS updates) and registered its SHA-256 (`7db94726ed7f9484f2b8cbc29af75b81cdfb909d64003c22492c9ff5176b5b0e`).
  - Separated `DATABASE_URL` (`rakshak_app_user`) from `MIGRATION_DATABASE_URL` in `.env.example` and `authoritative_migration_runner.mjs`.
  - Replaced `psql.exe` subprocess calls with `@prisma/client-pg` + `prisma db execute` in migration/baseline scripts so WDAC host blocks do not break provisioning/validation.

## 3. Secrets & Credential Verification
- `git ls-files .env.local` → empty (not tracked)
- `git check-ignore -v .env.local` → `.gitignore:34:.env*	.env.local` (ignored)
- `git diff a4e8a54 -- ":!prisma/dev.db"` secret scan → `SECRET_HITS_IN_DIFF: 0`
- `git diff --check -- ":!prisma/dev.db"` → `DIFF_CHECK_ISSUES: 0`

## 4. Phase 1–6 Protection & Migration Integrity Check
- **No Phase 1–6 regressions:** `405` immutability guards, `HttpOnly` cookie/CSRF protections, V2 custody hashing, and `canAccessCaseAsync`/`canAccessEvidenceAsync` remain intact.
- **Migration 12:** `MIG12_HAS_CRLF: false` (pure LF preserved on disk, matching expected SHA-256).

## 5. Verification Reports & Test Evidence
- **Reports Present:** All `7` `PHASE7_*.md`, `6` `PHASE7_1_*.md`, and `6` `PHASE7_2_*.md` reports (`19` files total) are present in the repository root.
- **Latest Verified Suite Results (Phase 7.2):**
  - `npm.cmd run build`: exit `0` (`33` static pages, `71` API routes)
  - `npx.cmd tsc --noEmit`: exit `0`
  - `npm.cmd test` (`tests/unit.test.mjs`): `8/8` passed
  - `npm.cmd audit`: exit `0` (`found 0 vulnerabilities`)
  - `scripts/check_frontend_imports.mjs` & `scripts/check_frontend_integrity.mjs`: exit `0`
  - `tests/phase1.security.test.mjs`: `9/9` passed
  - `tests/phase2_2.ocr_pilot.test.mjs`: `4/4` passed
  - `tests/phase3.backend.test.mjs`: `7/7` passed
  - `tests/phase4.e2e.test.mjs`: `6/6` passed
  - `tests/phase7.security.test.mjs`: `10/10` passed (`rakshak_app_user`)
  - Browser smoke test (`http://localhost:3030` on cut-over `.env.local`): PASS (`0` console errors)
- **Tests to Rerun Immediately Before Merging (Post-Commit):**
  - `npm.cmd ci && npm.cmd run build && npx.cmd tsc --noEmit && npm.cmd test`
  - `node --import ./tests/register-paths.mjs --test tests/phase7.security.test.mjs`
  - `verifyMigrationInventory()` check after staging/committing to confirm `core.autocrlf` did not alter `prisma/migrations_pg/*.sql` SHA-256 digests.

## 6. Merge Conflicts, Compatibility Risks & Target Branch Recommendation
- **Target Branch:** Merge into **`chore/rakshak-phase5-dependency-upgrade`** (`a4e8a54`) first (clean fast-forward merge with `0` conflicts once committed), preserving `checkpoint/rakshak-phase5-baseline` (`0ac8597`) untouched. Do **not** merge directly into `main` (`6a62838`) without first including `0ac8597` and `a4e8a54` (i.e., merge via `chore/rakshak-phase5-dependency-upgrade`).
- **Compatibility Risks:**
  1. `core.autocrlf=true` on Windows warns `LF will be replaced by CRLF` on modified files; ensure `prisma/migrations_pg/*.sql` retains LF on commit/checkout.
  2. Environments deploying this branch must apply Migration `12` (`20261213_phase7_rls_runtime_hardening.sql`) before switching runtime `DATABASE_URL` to `rakshak_app_user`.
