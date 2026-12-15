# RAKSHAK v3.0 — Phase 7 Full Regression Results

All automated checks and regression suites ran **after** the final Phase 7 code edits (`lib/prisma.ts`, `lib/ocrPipeline.ts`, `app/api/evidence/upload/route.ts`, `tests/phase7.security.test.mjs`) on branch `fix/rakshak-phase7-critical-security`.

| Check / Suite | Command | Exit Code | Result |
| --- | --- | --- | --- |
| Clean Install | `npm.cmd ci` | `0` | `135` packages added, `found 0 vulnerabilities` |
| Production Build | `npm.cmd run build` | `0` | `33` static pages, `71` API routes |
| Unit Tests | `npm.cmd test` (`tests/unit.test.mjs`) | `0` | `8/8` passed |
| TypeScript | `npx.cmd tsc --noEmit` | `0` | `0` errors |
| Dependency Audit | `npm.cmd audit` | `0` | `found 0 vulnerabilities` |
| Frontend Imports | `node scripts\check_frontend_imports.mjs` | `0` | All imports validated |
| Frontend Integrity | `node scripts\check_frontend_integrity.mjs` | `0` | `18` pages, `0` errors |
| Phase 1 Security Suite | `node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs` | `0` | `9/9` passed (`rakshak_p1_3d7040`) |
| Phase 2.2 OCR & Pilot Suite | `node --import ./tests/register-paths.mjs --test tests/phase2_2.ocr_pilot.test.mjs` | `0` | `4/4` passed (`rakshak_p2_2_dc44d3`) |
| Phase 3 Backend Suite | `node --import ./tests/register-paths.mjs --test tests/phase3.backend.test.mjs` | `0` | `7/7` passed |
| Phase 4 E2E Suite | `node --import ./tests/register-paths.mjs --test tests/phase4.e2e.test.mjs` | `0` | `6/6` passed (`rakshak_p4_184486`) |
| Phase 7 Security & RLS Suite | `node --import ./tests/register-paths.mjs --test tests/phase7.security.test.mjs` | `0` | `10/10` passed (`rakshak_p7_529814`, runtime role `rakshak_app_user`) |
| Browser Verification (`http://localhost:3028`) | Isolated browser check on `rakshak_p7_browser_test` (`rakshak_app_user`) | PASS | Login (`SYN-DL-INV`), Dashboard, Cases, Evidence (`evidence.html` + Chain of Custody), Graph, Reports: `0` console errors, `0` cross-dept leaks |
