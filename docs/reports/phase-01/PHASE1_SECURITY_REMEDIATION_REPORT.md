# RAKSHAK v3.0 — Phase 1 Security Remediation Report

**Phase:** Phase 1 — Critical Security Remediation & Automated Verification  
**Database:** PostgreSQL (isolated test database `rakshak_p1_842ac1` provisioned via authoritative migrations)  
**Status:** All confirmed P0 security vulnerabilities remediated and verified. System is **not** yet claimed production-ready.

---

## 1. Task 1 — Remediation of All 19 Unauthenticated API Routes

Every route was individually reviewed across all exported HTTP methods (`GET`, `POST`). Shared server-side guards were centralized in [lib/apiAuth.ts](file:///e:/Rakshak/lib/apiAuth.ts) (`requireAuth`, `requireCaseAccess`, `requireEvidenceAccess`), leveraging existing `authenticateOfficer()`, `hasPermission()`, `canAccessCaseAsync()`, `canAccessEvidenceAsync()`, and `getDepartmentScopeFilter()` from [services/authService.ts](file:///e:/Rakshak/services/authService.ts) and [lib/accessControl.ts](file:///e:/Rakshak/lib/accessControl.ts).

| # | Route | Methods | Auth & RBAC Enforcement | Deep Leak / IDOR Fixes |
|---|---|---|---|---|
| 1 | `/api/cases/[caseId]/graph` | `GET` | `requireCaseAccess(..., "read:content", ["syndicate:view", "syndicate:read"])` | Enforces case/dept tenancy |
| 2 | `/api/cases/[caseId]/dossier` | `GET` | `requireCaseAccess(..., "read:content", ["reports:view", "case:read:content", "case:view"])` | Enforces case/dept tenancy |
| 3 | `/api/cases/[caseId]/dossier/validate` | `GET` | `requireCaseAccess(..., "read:content", ["reports:view", "case:read:content", "case:view"])` | Enforces case/dept tenancy |
| 4 | `/api/cases/[caseId]/timeline` | `GET`, `POST` | `GET`: `read:content` + `["timeline:view", "timeline:read"]`; `POST`: `write` + `["case:edit", "case:write"]` | `POST` verifies all `evidenceId`s belong to `caseRecord.id` (`403` otherwise) |
| 5 | `/api/cases/[caseId]/legal` | `GET`, `POST` | `GET`: `read:content` + `["legal:view", "legal:read"]`; `POST`: `write` + `["legal:edit", "legal:write"]` | Enforces case/dept tenancy |
| 6 | `/api/cases/[caseId]/legal/map-evidence` | `POST` | `requireCaseAccess(..., "write", ["legal:edit", "legal:write"])` | Verifies `evidenceId` belongs to `caseRecord.id` (`404`) |
| 7 | `/api/cases/[caseId]/legal/review` | `POST` | `requireCaseAccess(..., "write", ["legal:edit", "legal:write", "case:workflow:approve"])` | Fixed IDOR: `mappingId` lookup now scoped with `caseId: caseRecord.id`; `reviewerName` bound to `authCheck.officer` |
| 8 | `/api/cases/[caseId]/communications` | `GET` | `requireCaseAccess(..., "read:content")` | Enforces case/dept tenancy |
| 9 | `/api/clusters/[clusterId]` | `GET` | `requireAuth(..., ["syndicate:view", "syndicate:read", "case:view"])` | Filters cluster `cases` and `comparison.cases` via `canAccessCaseAsync` (`403` if zero authorized cases) |
| 10 | `/api/clusters/[clusterId]/timeline` | `GET` | `requireAuth(..., ["syndicate:view", "syndicate:read", "timeline:view"])` | Filters timeline events to authorized cases via `canAccessCaseAsync` (`403` if zero authorized cases) |
| 11 | `/api/communications` | `GET` | `requireAuth(..., ["case:view", "evidence:view", "evidence:read:metadata"])` | Scopes query with `case: getDepartmentScopeFilter(officer)` |
| 12 | `/api/entities` | `GET` | `requireAuth(..., ["entities:view", "entity:read"])` | Scopes query with `evidence: { case: getDepartmentScopeFilter(officer) }` |
| 13 | `/api/entities/[id]` | `GET` | `requireAuth(..., ["entities:view", "entity:read"])` + `canAccessCaseAsync` on parent case | Scopes `relatedFacts` and `crossCaseLinks` by `getDepartmentScopeFilter(officer)` to prevent cross-dept leakage |
| 14 | `/api/evidence/[id]` | `GET` | `requireEvidenceAccess(..., "read:metadata")` | Scopes `crossCaseMatches` by `case: getDepartmentScopeFilter(officer)` |
| 15 | `/api/evidence/[id]/extract` | `POST` | `requireEvidenceAccess(..., "verify")` | Enforces case/dept tenancy & `evidence:verify` |
| 16 | `/api/evidence/[id]/text` | `GET` | `requireEvidenceAccess(..., "read:metadata")` | Enforces case/dept tenancy & `evidence:read:metadata` |
| 17 | `/api/evidence/[id]/verify` | `POST` | `requireEvidenceAccess(..., "verify")` | Enforces case/dept tenancy & `evidence:verify` |
| 18 | `/api/legal/provisions` | `GET` | `requireAuth(request)` | Requires valid authenticated officer session (`401` if unauthenticated); contains statutory BNS/IT Act/BSA text only |
| 19 | `/api/timeline` | `GET`, `POST` | `GET`: `["timeline:view", "timeline:read"]` + `deptFilter`; `POST`: `["case:edit", "case:write"]` + `canAccessCaseAsync` | `GET` scopes `crossCaseMatches` by `deptFilter`; `POST` verifies all `evidenceId`s belong to `caseRecord.id` (`403`) |

---

## 2. Task 2 — Dossier Export IDOR Remediation

Modified [app/api/cases/[caseId]/dossier/export/route.ts](file:///e:/Rakshak/app/api/cases/%5BcaseId%5D/dossier/export/route.ts):
1. Enforces `requireCaseAccess(request, caseId, "read:content", ["report:export"])` (verifying authentication, `report:export` permission, `canAccessCaseAsync`, and department tenancy).
2. Validates `format` against `["JSON", "ZIP", "PDF"]` (`400` on invalid format) and binds `officerName` to `auth.officer`.
3. For `ZIP` exports, iterates every evidence item and enforces `canAccessEvidenceAsync(auth.officer, { id: ev.id, caseId: c.id, case: c }, "read:binary")` before reading via `getEvidenceStorageAdapter().retrieveEvidence(ev.sha256Hash, true)`. Unauthorized binaries are excluded with a `BINARY_EXCLUDED` notice.
