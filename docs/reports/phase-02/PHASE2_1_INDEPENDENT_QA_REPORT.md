# RAKSHAK v3.0 — Phase 2.1 Independent QA Report

**Date:** 2026-12-12  
**Isolated Test Database:** PostgreSQL `rakshak_p2_1_c9aade` (provisioned via `tests/phase2_1.setup.mjs` with all 11 authoritative RLS migrations)  
**Server Under Test:** `npm run start` (`next start` on `http://localhost:3000`)  
**Status:** Controlled verification complete. System is **not** declared production-ready.

---

## 1. Executive Summary

Independent QA verified `npm run build`, `npm run start`, all **18 HTML pages**, all **7 backward-compatible redirect / alias pages** (including query-parameter preservation), **Workflows A–J** in a real Chrome browser against an isolated PostgreSQL database, desktop/tablet/mobile responsiveness, and the full **Phase 1 Security Regression Suite**.

### Defects Found & Fixed During Phase 2.1 Loop
1. **Desktop Horizontal Overflow on `cases.html` (`1440x900`):** Fixed `grid-template-columns` in [public/frontend/css/cases-neumorphic.css](file:///e:/Rakshak/public/frontend/css/cases-neumorphic.css) (`minmax(620px, 1.55fr) minmax(380px, 460px)` -> `minmax(0, 1.4fr) minmax(320px, 420px)`). Re-verified via screenshot at `1440x900` with zero horizontal clipping.
2. **Hardcoded `1,248` Entity Pagination Total:** Fixed in [public/frontend/js/entities.js](file:///e:/Rakshak/public/frontend/js/entities.js) to display `entitiesState.allEntities.length`. Re-verified: `"Showing 1–1 of 1 entities"`.
3. **Audit Log Pagination Showing `of 0 logs`:** Fixed `state.totalEventsCount = auditData.total ?? state.logs.length` in [public/frontend/js/audit.js](file:///e:/Rakshak/public/frontend/js/audit.js). Re-verified: `"Showing 1-9 of 9 logs"`.

---

## 2. Security Regression Verification

- **Command:** `node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs` (isolated PG DB `rakshak_p1_47d2e3`)
- **Result:** **PASS — 9 / 9 suites passed (0 failed)** in `7511ms`:
  - Authentication (`401` on all 19 routes + invalid tokens), RBAC (`VIEWER` `403`), cross-department isolation (`403` + zero `crossCaseMatches` leakage), evidence download (`403`), dossier export IDOR (`403`/`400`), extraction (`403`), and identifier manipulation (`403`/`404`) all remain enforced.
