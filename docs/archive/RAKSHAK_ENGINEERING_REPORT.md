# RAKSHAK v3.0 — Engineering Report

**Mode:** Implementation + Continuous Testing (`INSPECT -> PLAN -> IMPLEMENT -> TEST -> DIAGNOSE -> REPAIR -> REGRESSION -> DOCUMENT`)  
**Date:** 2026-12-12  

---

## 1. Summary of Engineering Upgrades

1. **Centralized API Authentication & Tenancy Enforcement (`P0`):**
   - Created [lib/apiAuth.ts](file:///e:/Rakshak/lib/apiAuth.ts) (`requireAuth`, `requireCaseAccess`, `requireEvidenceAccess`) as a single source of truth for session authentication, RBAC permission verification, and department/access-grant boundary checks.
   - Secured all **19 previously unauthenticated API routes** (`SEC-01` / `API-01`) and fixed the **dossier export IDOR** (`SEC-02`) in [app/api/cases/[caseId]/dossier/export/route.ts](file:///e:/Rakshak/app/api/cases/%5BcaseId%5D/dossier/export/route.ts).
2. **Production Build Recovery (`P0`):**
   - Diagnosed `npm run build` failure: Next.js 16.4.3 Turbopack panics on `@xyflow/react/dist/style.css` (`PostCssTransformedAsset` worker exit). Updated `"build"` in [package.json](file:///e:/Rakshak/package.json) to `npm run prisma:generate && next build --webpack`, which compiles and builds all 71 API routes and 33 static pages cleanly.
3. **Critical Functional & Security Fixes (`P1` / `P2`):**
   - **Forensic Timestamp Parsing (`BUG-03`):** Updated `parseTimestamp()` in [services/timelineService.ts](file:///e:/Rakshak/services/timelineService.ts) to parse explicit `DD/MM/YY` WhatsApp and `DD-Mon-YYYY` Bank SMS formats before falling back to native `Date`, preventing `DD <= 12` dates from being misparsed as `MM/DD/YY`.
   - **Audit Log Query & Validation (`BUG-02`):** Fixed `where.OR` overwrite when both `user` and `q` filters are supplied in [app/api/audit/route.ts](file:///e:/Rakshak/app/api/audit/route.ts), added `400` validation for invalid `startDate`/`endDate`, and returned `401` (instead of `403`) when unauthenticated.
   - **Real PDF Report Generation (`BUG-04`):** Updated [app/api/reports/generate/route.ts](file:///e:/Rakshak/app/api/reports/generate/route.ts) to enforce `canAccessCaseAsync`, return `401` when unauthenticated, and compute actual `fileSizeBytes`; updated [app/api/reports/[id]/download/route.ts](file:///e:/Rakshak/app/api/reports/%5Bid%5D/download/route.ts) to generate real `%PDF-` binary documents using `jspdf` (`Content-Type: application/pdf`).
   - **Authentication & Client Token Hardening (`SEC-03`, `SEC-04`, `SEC-05`, `SEC-06`, `SEC-08`, `BUG-05`):**
     - Removed hardcoded auto-provision admin credentials from [app/api/auth/login/route.ts](file:///e:/Rakshak/app/api/auth/login/route.ts) and removed the hardcoded demo credentials box/button from [public/frontend/pages/login.html](file:///e:/Rakshak/public/frontend/pages/login.html) and [public/frontend/js/login.js](file:///e:/Rakshak/public/frontend/js/login.js).
     - Stopped persisting `rakshak_token` in `localStorage` in [public/frontend/js/api.js](file:///e:/Rakshak/public/frontend/js/api.js) (relying on `HttpOnly` `rakshak_session` cookies).
     - Tightened the CSRF `localhost` / `127.0.0.1` origin allowance in [services/authService.ts](file:///e:/Rakshak/services/authService.ts) to non-production environments only, honored `process.env.SESSION_TTL_HOURS`, and removed the synthetic `"103.45.67.89"` fallback IP.
4. **Automated Test Infrastructure:**
   - Added [tests/register-paths.mjs](file:///e:/Rakshak/tests/register-paths.mjs), [tests/unit.test.mjs](file:///e:/Rakshak/tests/unit.test.mjs) (`npm test`), and [tests/api.integration.test.mjs](file:///e:/Rakshak/tests/api.integration.test.mjs) using Node's built-in `node:test` runner (zero extra dependencies).

---

## 2. Files Changed & Created

| File | Action | Purpose |
|---|---|---|
| `lib/apiAuth.ts` | Created | Shared auth, permission, case-access, and evidence-access guards |
| `app/api/cases/[caseId]/communications/route.ts` | Modified | Enforce `requireCaseAccess` |
| `app/api/cases/[caseId]/dossier/route.ts` | Modified | Enforce `requireCaseAccess` |
| `app/api/cases/[caseId]/dossier/validate/route.ts` | Modified | Enforce `requireCaseAccess` |
| `app/api/cases/[caseId]/dossier/export/route.ts` | Modified | Fix IDOR via `requireCaseAccess` + permissions |
| `app/api/cases/[caseId]/graph/route.ts` | Modified | Enforce `requireCaseAccess` |
| `app/api/cases/[caseId]/legal/route.ts` | Modified | Enforce `requireCaseAccess` on `GET` & `POST` |
| `app/api/cases/[caseId]/legal/map-evidence/route.ts` | Modified | Enforce `requireCaseAccess` |
| `app/api/cases/[caseId]/legal/review/route.ts` | Modified | Enforce `requireCaseAccess` |
| `app/api/cases/[caseId]/timeline/route.ts` | Modified | Enforce `requireCaseAccess` on `GET` & `POST` |
| `app/api/evidence/[id]/route.ts` | Modified | Enforce `requireEvidenceAccess` |
| `app/api/evidence/[id]/extract/route.ts` | Modified | Enforce `requireEvidenceAccess` |
| `app/api/evidence/[id]/text/route.ts` | Modified | Enforce `requireEvidenceAccess` |
| `app/api/evidence/[id]/verify/route.ts` | Modified | Enforce `requireEvidenceAccess` |
| `app/api/clusters/[clusterId]/route.ts` | Modified | Enforce `requireAuth` |
| `app/api/clusters/[clusterId]/timeline/route.ts` | Modified | Enforce `requireAuth` |
| `app/api/legal/provisions/route.ts` | Modified | Enforce `requireAuth` |
| `app/api/communications/route.ts` | Modified | Enforce `requireAuth` + `getDepartmentScopeFilter` |
| `app/api/entities/route.ts` | Modified | Enforce `requireAuth` + `getDepartmentScopeFilter` |
| `app/api/entities/[id]/route.ts` | Modified | Enforce `requireAuth` + `canAccessCaseAsync` |
| `app/api/timeline/route.ts` | Modified | Enforce `requireAuth` + `getDepartmentScopeFilter` (`GET`) and `canAccessCaseAsync` (`POST`) |
| `app/api/audit/route.ts` | Modified | Fix `where.OR` overwrite, validate dates, return `401` on unauthenticated |
| `app/api/reports/generate/route.ts` | Modified | Enforce `canAccessCaseAsync`, `401` on unauthenticated, real `fileSizeBytes`, remove fake IP |
| `app/api/reports/[id]/download/route.ts` | Modified | Generate real `jspdf` PDF binary for `PDF` format, `401` on unauthenticated, remove fake IP |
| `app/api/auth/login/route.ts` | Modified | Remove hardcoded auto-provision admin credentials and fake IP |
| `services/authService.ts` | Modified | Honor `SESSION_TTL_HOURS`, tighten CSRF `localhost` check to dev, remove fake IP |
| `services/timelineService.ts` | Modified | Fix `parseTimestamp` order for `DD/MM/YY` WhatsApp & `DD-Mon-YYYY` SMS |
| `public/frontend/pages/login.html` | Modified | Remove hardcoded demo credentials UI box |
| `public/frontend/js/login.js` | Modified | Remove hardcoded demo credentials handler |
| `public/frontend/js/api.js` | Modified | Stop storing `rakshak_token` in `localStorage` |
| `package.json` | Modified | Set `build` to `next build --webpack`; add `test` script |
| `tests/register-paths.mjs` | Created | `@/*` tsconfig alias resolver for `node --test` |
| `tests/unit.test.mjs` | Created | Unit tests for crypto, timeline, validators, and RBAC |
| `tests/api.integration.test.mjs` | Created | Live API integration, security, upload/SHA-256, and PDF tests |
