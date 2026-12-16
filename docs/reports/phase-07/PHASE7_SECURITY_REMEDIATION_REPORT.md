# RAKSHAK v3.0 — Phase 7 Security Remediation Report

- **Branch:** `fix/rakshak-phase7-critical-security` (branched from `chore/rakshak-phase5-dependency-upgrade` at `a4e8a54bb66f3f3228798e05733fe64301fa21e3`)
- **Preserved Checkpoint:** `checkpoint/rakshak-phase5-baseline` (`0ac8597590f0f5f90960247317b5b8683eaf1799`) — untouched

## 1. Phase B — Critical API Authorization Fixes

| Target | File | Reason & Exact Modification | Verification |
| --- | --- | --- | --- |
| `POST /api/clusters` | `app/api/clusters/route.ts` | Added `authenticateOfficer`, `ACTIVE` status check, `hasPermission("case:edit" \| "case:write")`, strict input validation (`name`, 1–50 `caseIds`), DB existence check (`404`), per-case `canAccessCaseAsync(officer, c, "write")` (`403`), and `$transaction` cluster creation. | `tests/phase7.security.test.mjs` #2 (`401`, `403`, `201`) |
| `GET / POST /api/evidence/[id]/custody` | `app/api/evidence/[id]/custody/route.ts` | Replaced unauthenticated `GET` and unscoped `POST` with `requireEvidenceAccess(request, id, "read:metadata")`; `POST` additionally enforces `evidence:verify` / `evidence:custody:transfer` / `case:edit`. Preserved `405` on `PUT`/`PATCH`/`DELETE`. | `tests/phase7.security.test.mjs` #3 (`401`, `403/404`, `200`) |
| `GET /api/evidence/[id]/facts` | `app/api/evidence/[id]/facts/route.ts` | Removed conditional `if (auth && auth.officer)` bypass; replaced with mandatory `requireEvidenceAccess(request, id, "read:metadata")`. | `tests/phase7.security.test.mjs` #4 (`401`, `403/404`, `200`) |
| `GET /api/facts/[id]` | `app/api/facts/[id]/route.ts` | Removed conditional `if (auth && auth.officer)` bypass; enforced mandatory `401` when unauthenticated, `ACTIVE` status (`403`), `evidence:view`/`evidence:read:metadata`/`case:view` (`403`), and `canAccessCaseAsync` + `canAccessDepartmentAsync` (`403`). | `tests/phase7.security.test.mjs` #4 (`401`, `403/404`, `200`) |

## 2. Phase C — High-Priority Access Control Fixes

| Target | File | Reason & Exact Modification | Verification |
| --- | --- | --- | --- |
| `GET /api/evidence` | `app/api/evidence/route.ts` | Replaced mutable `whereConditions.case = ...` with `AND`-composed clauses combining `getDepartmentScopeFilter(auth.officer)` and optional `caseId` filter; scoped `evidence.groupBy` by `deptOnlyWhere` so `categoryCounts` never leaks across departments. | `tests/phase7.security.test.mjs` #5 (`0` leaked items/counts) |
| `POST /api/entities/links/[id]/review` | `lib/entityReview.ts` | Loaded `sourceCase` and `targetCase` on `EntityLink` and enforced `canAccessCaseAsync(officer, ..., "write")` before allowing review transitions (`403` when unauthorized). | `tests/phase7.security.test.mjs` #6 (`403/404` cross-dept, `200` own-dept) |
| `GET /api/clusters/[clusterId]/timeline` | `services/clusterService.ts`, `app/api/clusters/[clusterId]/timeline/route.ts` | Included `caseId: m.case.id` in `getClusterTimeline()` output and changed route filter to fail closed: `Boolean(e.caseId) && allowedSet.has(e.caseId)`. | `tests/phase7.security.test.mjs` #7 |
| `GET /api/reports/analytics` | `app/api/reports/analytics/route.ts` | Enforced `401`/`403`, applied `getDepartmentScopeFilter(auth.officer)` to all queries, removed all fabricated fallbacks (`12`, `42`, `242`, `684`, `137`, `56`, hardcoded `topEntities` and `activityTrend`), and computed metrics from authorized DB rows. | `tests/phase7.security.test.mjs` #8 |
| `GET / POST /api/audit/export` | `app/api/audit/export/route.ts` | Enforced `401` on missing auth, `403` on missing `audit:export`, validated `CSV`/`JSON` format (`400`), applied department scoping (`buildScopedAuditWhere`) for non-global roles, and removed fake `"103.45.67.89"` IP fallback (records `null`). | `tests/phase7.security.test.mjs` #9 |

## 3. Additional Supporting Fixes Discovered During Testing
- `lib/prisma.ts`: Added `SAVEPOINT` / `RELEASE SAVEPOINT` / `ROLLBACK TO SAVEPOINT` around nested `$transaction` calls inside active `AsyncLocalStorage` PostgreSQL tenant transactions so caught errors do not abort the outer request transaction (`25P02`).
- `lib/ocrPipeline.ts`: Replaced hardcoded `sequenceNumber: 1` `custodyEvent.create().catch(() => {})` with `appendCustodyEventAsync(...)` so OCR custody events preserve the canonical V2 chain without triggering `P2002` inside active transactions.
- `app/api/evidence/upload/route.ts`: Wrapped background `runExtractionWorker` in `withTenantContext(basePrisma, ...)` via `setImmediate` so async post-upload extraction executes under its own PostgreSQL RLS transaction.
