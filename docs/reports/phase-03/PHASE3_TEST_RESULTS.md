# RAKSHAK v3.0 — Phase 3 Test Results

**Date:** 2026-12-12  

| Suite | Command | Isolated DB | Result | Scope |
|---|---|---|---|---|
| **Phase 3 Backend Suite** | `node --import ./tests/register-paths.mjs --test tests/phase3.backend.test.mjs` | `rakshak_p3_796c93` | **PASS (7/7)** | DB constraints, timeline edge cases, parseable `pdf-parse` PDFs (populated & empty), all 9 audit filter/tenancy cases, graph dept scoping, expired session, CSRF, fail-closed secrets, zero mock bounding boxes |
| **Phase 2.2 OCR & Pilot Suite** | `node --import ./tests/register-paths.mjs --test tests/phase2_2.ocr_pilot.test.mjs` | `rakshak_p2_2_85ec79` | **PASS (4/4)** | OCR auth/RBAC, text/PNG/corrupt PDF/MP3, Pilot Readiness & Feedback |
| **Phase 1 Security Regression** | `node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs` | `rakshak_p1_791787` | **PASS (9/9)** | All 19 routes, dossier export IDOR, cross-dept isolation |
| **Unit Tests** | `cmd /c npm test` | N/A | **PASS (8/8)** | `lib/crypto`, `services/timelineService`, `lib/validators`, `lib/accessControl` |
| **TypeScript Check** | `node ./node_modules/typescript/bin/tsc --noEmit` | N/A | **PASS (0)** | Full workspace |
| **Production Build** | `cmd /c npm run build` | N/A | **PASS (0)** | `prisma:generate` + `next build --webpack` |
