# RAKSHAK v3.0 — Test Results Report

**Date:** 2026-12-12  
**Node.js:** `v24.15.0`  

---

## 1. Automated Unit Tests (`tests/unit.test.mjs`)

- **Command:** `npm test` (`node --import ./tests/register-paths.mjs --test tests/unit.test.mjs`)
- **Result:** **PASS — 8 / 8 tests passed (0 failed, 0 skipped)**
- **Suites Verified:**
  - `lib/crypto`: deterministic SHA-256 hashing, format validation, `HashMismatchError` on mismatch.
  - `services/timelineService`: `DD/MM/YY` WhatsApp parsing without `MM/DD` ambiguity (`08/09/26` -> Sept 8), Bank SMS & ISO-8601 parsing, invalid timestamp rejection, phase classification & ascending sort.
  - `lib/validators`: Indian phone (`+91`), UPI, IFSC, email, domain normalization.
  - `lib/accessControl`: role permissions, cross-department boundaries, `SYS_ADMIN` case content denial, `DEPT_ADMIN` privilege ceilings.

---

## 2. Live API Integration & Security Suite (`tests/api.integration.test.mjs`)

- **Target:** Live Next.js server at `http://localhost:3000` (`.env.local` PostgreSQL `rakshak_demo` database)
- **Command:** `node --import ./tests/register-paths.mjs --test tests/api.integration.test.mjs`
- **Result:** **PASS — 7 / 7 tests passed (0 failed, 0 skipped)**
- **Scenarios Verified:**
  1. `GET /api/health` returns `200 HEALTHY`.
  2. All **19 previously unauthenticated API routes** reject unauthenticated requests with `401`.
  3. `POST /api/auth/login` authenticates via `HttpOnly` `rakshak_session` cookie and rejects invalid passwords (`401`).
  4. Cross-department case read (`GET /api/cases/:id`), cross-department dossier export (`POST /api/cases/:id/dossier/export`), and `VIEWER` dossier export all return `403`.
  5. `POST /api/evidence/upload` rejects client/server SHA-256 mismatch (`422`), rejects `VIEWER` uploads (`403`), accepts valid upload (`201`), and supports `GET /api/evidence/:id/custody` + `POST /api/evidence/:id/verify` (`200`).
  6. `POST /api/reports/generate` + `GET /api/reports/:id/download` generates and downloads a valid `application/pdf` (`%PDF-` header) with non-hardcoded `fileSizeBytes`.
  7. `GET /api/graph`, `GET /api/timeline` return `200` for authorized investigator; `GET /api/audit` returns `403` for investigator without `audit:view`.

---

## 3. TypeScript & Static Frontend Checks

- **TypeScript (`node ./node_modules/typescript/bin/tsc --noEmit`):** **PASS** (exit 0)
- **Frontend ES Module Imports (`node scripts/check_frontend_imports.mjs`):** **PASS** (all imports/exports across 21 JS files validated)
- **Frontend HTML/JS Integrity (`node scripts/check_frontend_integrity.mjs`):** **PASS** (18 HTML pages, 0 broken links, 0 JS syntax errors)

---

## 4. Production Build (`next build --webpack`)

- **Command:** `node ./node_modules/next/dist/bin/next build --webpack` (executed outside Windows sandbox)
- **Result:** **PASS** (exit 0) — compiled in 24.3s, TypeScript finished in 4.0s, 33/33 static pages generated, all 71 API routes built.
- **Note:** Default `next build` (Turbopack) fails with `TurbopackInternalError` on `@xyflow/react/dist/style.css`; [package.json](file:///e:/Rakshak/package.json) `"build"` was updated to use `--webpack`. Also, Next.js `16.4.3` emitted a security advisory notice recommending an upgrade.

---

## 5. Browser End-to-End Verification (`http://localhost:3000`)

- **Result:** **PASS — 5 / 5 checks passed**
  1. `http://localhost:3000` redirects to `/frontend/pages/login.html`.
  2. Login UI renders without uncaught JS/page errors; hardcoded demo credentials box and "Fill Credentials" button are confirmed removed.
  3. Invalid login (`BADGE-INVALID` / `WrongPass123!`) displays `"Invalid badge number, email, or password."` cleanly.
  4. `/frontend/pages/onboard-request.html` redirects to `/frontend/pages/cross-dept.html?action=onboard` and renders the onboarding modal without JS errors.
  5. Unauthenticated access to `/frontend/pages/dashboard.html` redirects to `/frontend/pages/login.html?returnUrl=%2Ffrontend%2Fpages%2Fdashboard.html`.

---

## 6. Checks NOT Verified / Not Configured

- **ESLint (`lint`):** **NOT VERIFIED** — no `eslint` package or `lint` script is configured in [package.json](file:///e:/Rakshak/package.json).
- **Authenticated Browser UI Walkthrough:** **NOT VERIFIED** — browser E2E tested unauthenticated/login/redirect/onboarding flows without creating persistent UI-level case/evidence mutations.
- **Legacy Phase 32–46 PG Scripts (`scripts/test_phase*.mjs`):** **NOT EXECUTED** — require provisioning isolated `rakshak_phase*_test` PostgreSQL databases.
