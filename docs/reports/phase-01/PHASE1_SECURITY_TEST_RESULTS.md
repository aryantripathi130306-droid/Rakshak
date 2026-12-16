# RAKSHAK v3.0 — Phase 1 Security Test Results

**Date:** 2026-12-12  
**Isolated Test Database:** PostgreSQL `rakshak_p1_842ac1` (provisioned via `scripts/authoritative_migration_runner.mjs` with all 11 RLS migrations; 31 tables, 20 RLS, 20 FORCE RLS, 21 policies)  
**Test Suite:** [tests/phase1.security.test.mjs](file:///e:/Rakshak/tests/phase1.security.test.mjs)

---

## 1. Phase 1 Security Regression Suite Results

**Command:** `node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs`  
**Result:** **PASS — 9 / 9 test suites passed (0 failed, 0 skipped)** in `9279ms`

| Test Category | Verified Scenarios | Result |
|---|---|---|
| **A. Unauthenticated Requests** | All 19 routes (`GET` & `POST`) + `POST /api/cases/:id/dossier/export` return `401` | **PASS** |
| **B. Valid Authorized Officer Requests** | `DELHI` investigator (`INVESTIGATOR`) succeeds (`200`/`201`) across all 19 routes (`GET` & `POST`) and `dossier/export` (`JSON` & `ZIP`) | **PASS** |
| **C. Invalid Session Tokens** | Malformed Bearer token and invalid `rakshak_session` cookie return `401` | **PASS** |
| **D. VIEWER Restricted Operations** | `VIEWER` blocked (`403`) on `dossier/export`, `legal` (`POST`, `map-evidence`, `review`), `timeline` (`POST`), `evidence/extract`, `evidence/verify` | **PASS** |
| **E. Cross-Department Case Access** | `DELHI` officer blocked (`403`) on `MUMBAI` case/evidence/entity routes; `evidence/[id]`, `entities/[id]`, and `clusters/[clusterId]` verified not to leak `MUMBAI` case records | **PASS** |
| **F. Unauthorized Evidence Download** | `GET /api/evidence/:id/download` returns `403` for cross-department officer and `SYS_ADMIN` | **PASS** |
| **G. Unauthorized Dossier Export** | `POST /api/cases/:id/dossier/export` returns `403` for cross-dept officer, `VIEWER`, and `SYS_ADMIN`; returns `400` on invalid format (`EXE`) | **PASS** |
| **H. Unauthorized Evidence Extraction** | `POST /api/evidence/:id/extract` returns `403` for cross-department officers in both directions | **PASS** |
| **I. Resource Identifier Manipulation** | Cross-case `mappingId` on `legal/review` returns `404`; cross-case `evidenceId` on `cases/:id/timeline`, `/api/timeline`, and `legal/map-evidence` returns `403`/`404` | **PASS** |

---

## 2. Build, TypeScript & Unit Test Verification

- **Production Build (`node ./node_modules/next/dist/bin/next build --webpack`):** **PASS** (exit 0)
- **TypeScript (`node ./node_modules/typescript/bin/tsc --noEmit`):** **PASS** (exit 0)
- **Unit Tests (`npm test` / [tests/unit.test.mjs](file:///e:/Rakshak/tests/unit.test.mjs)):** **PASS** (8 / 8 passed)
