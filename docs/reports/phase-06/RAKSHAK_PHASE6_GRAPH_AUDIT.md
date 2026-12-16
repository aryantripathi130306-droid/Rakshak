# RAKSHAK v3.0 — Phase 6 Cross-Case Graph Audit

## 1. Duplicate Graph Implementations (`CONFIRMED`)
Two active graph engines still run in production routes:
1. **`lib/graphIntelligence.ts` (Phase 37 Engine)** — used by `GET /api/graph` (`app/api/graph/route.ts`) and `GET /api/graph/path` (`app/api/graph/path/route.ts`):
   - `resolveAuthorizedGraph()` (lines 84–288): Bounded BFS (`MAX_TRAVERSAL_DEPTH = 3`, `MAX_RESULT_LIMIT = 100`) traversing `CaseEntity` → `EntityLink` → `Case`, masking identifiers via `maskIdentifier()`.
   - `resolveGlobalCrossCaseGraph()` (lines 510–835): Case-to-case cross-cluster graph (`CASE_TO_CASE_CROSS_CLUSTER`), filters `Case` via `canAccessCaseAsync()`, restricts `EntityLink` to `authorizedCaseIds`, excludes `isGeneric` and `REJECTED`/`REVOKED` by default, and includes `EntityLinkReview` history.
2. **`services/graphService.ts` (Legacy Engine)** — still used by `GET /api/cases/[caseId]/graph` (`app/api/cases/[caseId]/graph/route.ts:28`):
   - `resolveGraphIntelligence()` (lines 80–520): Ignores `EntityLink` / `EntityLinkReview`, groups `CaseEntity` in memory, assigns heuristic `riskScore` (0–100) from case frequency, exposes unmasked `normVal`/`rawValue` in node labels (`line 326`), contains hardcoded demo names `["Rahul Sharma", "Amit Kumar"]` (`line 342`), and queries `extractedFact.findMany` without department scoping (`lines 208–211`).

## 2. Detailed Findings

### GRAPH-01: Duplicate Legacy Graph Engine Active on `/api/cases/[caseId]/graph`
- **Classification:** `CONFIRMED`
- **Category:** Cross-Case Graph & Data Privacy
- **Severity:** High
- **Affected file:** `services/graphService.ts`, `app/api/cases/[caseId]/graph/route.ts`
- **Affected function:** `resolveGraphIntelligence` (`services/graphService.ts:80-520`)
- **Exact code location:** `app/api/cases/[caseId]/graph/route.ts:28`; `services/graphService.ts:208-211, 326, 342`
- **Original claim:** Duplicate graph implementations exist with unmasked identifiers and heuristic risk scores.
- **Actual implementation:** `GET /api/cases/[caseId]/graph` still invokes `services/graphService.ts`, bypassing `EntityLink` review states, `isGeneric` filters, and `maskIdentifier()`.
- **Verification method:** Static code inspection.
- **Observed result:** Confirmed active in `app/api/cases/[caseId]/graph/route.ts`.
- **Root cause:** Phase 37 graph consolidation only migrated `/api/graph` and `/api/graph/path`, leaving `/api/cases/[caseId]/graph` on `services/graphService.ts`.
- **Technical impact:** Exposes unmasked PII/financial identifiers, unreviewed/generic matches, and hardcoded demo strings.
- **Recommended correction:** Migrate `GET /api/cases/[caseId]/graph` to `resolveAuthorizedGraph()` in `lib/graphIntelligence.ts` and retire `services/graphService.ts`.
- **Required regression test:** Assert `/api/cases/[caseId]/graph` returns masked values and excludes `REJECTED`/`REVOKED`/`isGeneric` links.

### GRAPH-02: Unauthenticated Cluster Creation (`POST /api/clusters`) & Timeline Filter Bypass
- **Classification:** `NEW FINDING`
- **Category:** API Authorization / Cross-Case Clusters
- **Severity:** Critical
- **Affected file:** `app/api/clusters/route.ts`, `app/api/clusters/[clusterId]/timeline/route.ts`, `services/clusterService.ts`
- **Affected function:** `POST` (`clusters/route.ts:61-101`), `getClusterTimeline` (`clusterService.ts:136-145`)
- **Exact code location:** `app/api/clusters/route.ts:61-101`; `app/api/clusters/[clusterId]/timeline/route.ts:25-41`
- **Original claim:** Cluster endpoints are RBAC and case-access protected.
- **Actual implementation:** `POST /api/clusters` has **no** authentication, permission, or case-access check. Additionally, `getClusterTimeline()` omits `caseId` on returned events, causing `GET /api/clusters/[clusterId]/timeline` line 41 (`!e.caseId`) to bypass case authorization. Also `GET /api/clusters/[clusterId]` line 23 falls back to `allClusters[0]` if not found.
- **Verification method:** Direct source inspection.
- **Observed result:** Confirmed unauthenticated `POST` and bypassed timeline filter.
- **Root cause:** Missing `authenticateOfficer` / `canAccessCaseAsync` in `POST` handler and omitted `caseId` projection in `getClusterTimeline`.
- **Technical impact:** Unauthenticated arbitrary cluster creation and cross-department timeline leakage.
- **Recommended correction:** Require `requireAuth(request, ["case:edit", "syndicate:view"])` + `canAccessCaseAsync` per `caseId` on `POST /api/clusters`, include `caseId` in `getClusterTimeline()`, and return `404` when `clusterId` is missing.
- **Required regression test:** Assert `POST /api/clusters` returns `401` unauthenticated and `403` for unauthorized `caseIds`.

### GRAPH-03: Missing Case/Department Check in `submitEntityLinkReview()` & Non-Canonical Link Upsert
- **Classification:** `NEW FINDING`
- **Category:** Cross-Department IDOR / Entity Resolution
- **Severity:** High
- **Affected file:** `lib/entityReview.ts`, `app/api/entities/resolve/route.ts`, `lib/graphIntelligence.ts`
- **Affected function:** `submitEntityLinkReview` (`lib/entityReview.ts:112-208`), `POST` (`entities/resolve/route.ts:62-138`), `resolveAuthorizedGraph` (`lib/graphIntelligence.ts:180-250`)
- **Exact code location:** `lib/entityReview.ts:112-208`; `app/api/entities/resolve/route.ts:62-138`; `lib/graphIntelligence.ts:180-250`
- **Original claim:** Entity link review and single-case graph respect department isolation and generic-link filtering.
- **Actual implementation:** `submitEntityLinkReview()` checks `PERMITTED_REVIEW_ROLES` only without `canAccessCase()` on `sourceCaseId`/`targetCaseId`; `POST /api/entities/resolve` scans `caseEntity` across all departments without canonical `(sourceCaseId, targetCaseId)` ordering; `resolveAuthorizedGraph()` does not exclude `isGeneric` or `REJECTED`/`REVOKED` when `statusFilter === "ALL"`.
- **Verification method:** Static code inspection.
- **Observed result:** Confirmed across all three files.
- **Root cause:** Missing resource-level authorization in review service and inconsistent filtering vs `resolveGlobalCrossCaseGraph`.
- **Technical impact:** Cross-department link tampering and duplicate `(A,B)` / `(B,A)` `EntityLink` rows.
- **Recommended correction:** Enforce `canAccessCaseAsync` in `submitEntityLinkReview()`, canonicalize `(sourceCaseId, targetCaseId)` order in `resolve`, and apply `isGeneric` + `REJECTED`/`REVOKED` exclusions in `resolveAuthorizedGraph()`.
- **Required regression test:** Assert Dept A investigator receives `403` reviewing a Dept B `EntityLink`.
