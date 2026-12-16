# RAKSHAK v3.0 — Phase 7.1 Tenant Context & Concurrency Test Results

Verified via `p71_live_verify.mjs` against isolated PostgreSQL `rakshak_p71_8387f8` and `next start --port 3029` running as `rakshak_app_user`:

| Check | Code Path | Observed Result | Status |
| --- | --- | --- | --- |
| `AsyncLocalStorage` + `Proxy` binding | `lib/tenantContext.ts`, `lib/prisma.ts`, `lib/apiAuth.ts` (`withRlsSession`) | All model & raw queries run on the active `tx` inside `$transaction` | **PASS** |
| Concurrent multi-dept HTTP requests | `10` parallel `GET /api/cases` alternating Dept A & Dept B | `CONCURRENT_10_ISOLATED: true` — zero officer/dept/session leakage | **PASS** |
| Nested `$transaction` + `SAVEPOINT` | `lib/prisma.ts:68-92` (`SAVEPOINT` / `ROLLBACK TO SAVEPOINT`) | `SAVEPOINT_RECOVERY_CASES: ["p71-case-a1"]` — outer tx recovers cleanly after caught SQL error | **PASS** |
| Unhandled error rollback & pool reuse | `appPrisma.case.findMany()` immediately after thrown error in `$transaction` | `AFTER_ROLLBACK_NO_CTX_ROWS: 0` — zero leaked tenant context on pooled connection | **PASS** |
| Background OCR tenant context | `app/api/evidence/upload/route.ts:283-294` (`setImmediate` + `withTenantContext`) | Uses dedicated `withTenantContext(basePrisma, ...)` transaction | **PASS** |
