# RAKSHAK v3.0 — Phase 2.2 Regression Results

**Date:** 2026-12-12  

| Check | Command | Result | Scope / Notes |
|---|---|---|---|
| Production Build | `cmd /c npm run build` | **PASS** (exit 0) | `prisma:generate` + `next build --webpack`; 33 static pages, 71 API routes |
| TypeScript Check | `node ./node_modules/typescript/bin/tsc --noEmit` | **PASS** (exit 0) | Full workspace |
| Unit Tests | `cmd /c npm test` | **PASS** (8/8) | `tests/unit.test.mjs` |
| Phase 2.2 OCR & Pilot Suite | `node --import ./tests/register-paths.mjs --test tests/phase2_2.ocr_pilot.test.mjs` | **PASS** (4/4) | Isolated PG DB `rakshak_p2_2_a7a5ed` |
| Phase 1 Security Regression | `node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs` | **PASS** (9/9) | Isolated PG DB `rakshak_p1_5dbdba` |
| Frontend Imports & Integrity | `check_frontend_imports.mjs`, `check_frontend_integrity.mjs` | **PASS** (exit 0) | 18 HTML pages, 21 JS controllers |
| Browser E2E (Workflows C & J) | Real Chrome against `npm run start` (`rakshak_p2_1_3063fa`) | **PASS** | OCR trigger/preview/entities + Pilot Readiness/Feedback persistence & triage |

*(Workflows A, B, D, E, F, G, H, I were verified in Phase 2.1 browser QA and their underlying API/security paths were re-verified in Phase 1 & Phase 2.2 automated suites.)*
