# RAKSHAK v3.0 — Phase 7.2 Regression Results

All automated checks and PostgreSQL regression suites ran after the final Phase 7.2 updates (`scripts/authoritative_migration_runner.mjs`, `scripts/validate_security_baseline.mjs`):

| Suite / Check | Command | Exit Code | Result |
| --- | --- | --- | --- |
| Production Build | `npm.cmd run build` | `0` | `33` static pages, `71` API routes |
| TypeScript | `npx.cmd tsc --noEmit` | `0` | `0` errors |
| Unit Tests | `npm.cmd test` (`tests/unit.test.mjs`) | `0` | `8/8` passed |
| Dependency Audit | `npm.cmd audit` | `0` | `found 0 vulnerabilities` |
| Frontend Imports | `node scripts\check_frontend_imports.mjs` | `0` | All imports validated |
| Frontend Integrity | `node scripts\check_frontend_integrity.mjs` | `0` | `18` pages, `0` errors |
| Phase 1 Security Suite | `node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs` | `0` | `9/9` passed (`rakshak_p1_a62e09`) |
| Phase 2.2 OCR & Pilot Suite | `node --import ./tests/register-paths.mjs --test tests/phase2_2.ocr_pilot.test.mjs` | `0` | `4/4` passed (`rakshak_p2_2_44be98`) |
| Phase 3 Backend Suite | `node --import ./tests/register-paths.mjs --test tests/phase3.backend.test.mjs` | `0` | `7/7` passed |
| Phase 4 E2E Suite | `node --import ./tests/register-paths.mjs --test tests/phase4.e2e.test.mjs` | `0` | `6/6` passed (`rakshak_p4_0afacf`) |
| Phase 7 Security & RLS Suite | `node --import ./tests/register-paths.mjs --test tests/phase7.security.test.mjs` | `0` | `10/10` passed (`rakshak_p7_831531`) |
| Browser Smoke Test (`http://localhost:3030`) | Cut-over `.env.local` (`rakshak_app_user` on `rakshak_demo`) | **PASS** | Login, Dashboard, Cases, Graph: `0` console errors |
