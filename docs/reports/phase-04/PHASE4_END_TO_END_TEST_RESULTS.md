# RAKSHAK v3.0 — Phase 4 End-to-End Test Results

> [!NOTE]
> All tests were executed against isolated disposable PostgreSQL databases populated exclusively with synthetic fixtures. This system is **not** declared production-ready, and synthetic data does **not** represent real investigative intelligence.

## 1. Automated Command & Test Matrix

| Check / Suite | Command Executed | Result | Pass / Fail Counts |
|---|---|---|---|
| **Production Build** | `cmd /c npm run build` | **PASS** | Exit `0` (33/33 static pages, Prisma SQLite & PG clients generated) |
| **TypeScript Check** | `node .\node_modules\typescript\bin\tsc --noEmit` | **PASS** | Exit `0` |
| **Unit Tests** | `cmd /c npm test` | **PASS** | `8` pass / `0` fail (`tests/unit.test.mjs`) |
| **Phase 1 Security Regression** | `node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs` | **PASS** | `9` pass / `0` fail |
| **Phase 2.2 OCR & Pilot Regression** | `node --import ./tests/register-paths.mjs --test tests/phase2_2.ocr_pilot.test.mjs` | **PASS** | `4` pass / `0` fail |
| **Phase 3 Backend Regression** | `node --import ./tests/register-paths.mjs --test tests/phase3.backend.test.mjs` | **PASS** | `7` pass / `0` fail |
| **Phase 4 E2E Integration** | `node --import ./tests/register-paths.mjs --test tests/phase4.e2e.test.mjs` | **PASS** | `6` pass / `0` fail |
| **CLI Demo Seeding Guards & Idempotency** | `cmd /c npm run seed:demo` (no flag, `NODE_ENV=production`, and 2x `ALLOW_DEMO_SEED=true` on `rakshak_p4_cli_test`) | **PASS** | Guards exit `1`; Run 1 & Run 2 identical counts (`2` depts, `4` officers, `3` cases, `4` evidence, `4` custodyEvents, `7` caseEntities, `2` entityLinks, `2` timelineEvents) |

## 2. Browser End-to-End Demo Journey (`http://localhost:3014`, isolated DB `rakshak_p4_browser`)

Verified by the Browser E2E Verifier subagent ([recording.mp4](file:///C:/Users/Aryan%20Tripathi/.gemini/antigravity/brain/dcc6af82-702c-4b01-9016-65ea395d1e6d/recording.mp4)):

1. **Login (`SYN-DL-INV`)**: Root `/` redirected to `/frontend/pages/login.html`; login succeeded and redirected to `/frontend/pages/dashboard.html`.
2. **Dashboard (`dashboard.html`)**: Showed `Total Cases: 2`, `Evidence Items: 3`, `Persons of Interest: 3`, `Linked Cases: 0`. Listed Delhi cases `SYN-DL-2026-002` and `SYN-DL-2026-001`; Mumbai `SYN-MH-2026-001` was not shown.
3. **Cases (`cases.html`)**: Listed `Showing 1 to 2 of 2 cases`; clicking `SYN-DL-2026-001` loaded case metadata (`Synthetic Complainant A`, `OPEN`, `Task Scam`).
4. **Evidence (`evidence.html`)**: Listed `Showing 1 to 3 of 3 evidence files`: `syn_screenshot.png` (`68 B`), `syn_bank_statement.pdf` (`4 KB`), `syn_whatsapp_chat.txt` (`159 B`).
5. **SHA-256 Integrity Verification**: `POST /api/evidence/p4-evi-03/verify` returned HTTP `200` (`verified: true`, `hashMatch: true`, `fileExists: true`, `fileSizeBytes: 68`, `algorithm: "SHA-256"`).
6. **Forensic OCR (`syn_bank_statement.pdf`)**: `Run Forensic OCR` transitioned status to `COMPLETED` (`PDF_PARSE_V1`, `230 chars • 98% conf`), rendered extracted text, and updated recognized entities from `1` to `4` (`UPI syn.mule@okicici`, `PHONE +919811000901`, `UTR 919811000901`, `DOMAIN syn.mule`).
7. **Entities (`entities.html`)**: Displayed `Total Entities: 6` (`Showing 1–6 of 6 entities`).
8. **Cross-Case Graph (`graph.html`)**: Displayed `2 cases • 5 identifiers`, `1` Cross-Case Link (`CONFIRMED`), department filter restricted to `SYN-DL-01`, and explainable non-accusatory reason for `SYN-DL-2026-001 <-> SYN-DL-2026-002` (`UPI: s***e@okicici • EXACT_IDENTIFIER_MATCH`).
9. **Timeline (`timeline.html`)**: Displayed `2` chronological UTC-normalized events (`8 Sep 2026 11:44 AM`, `9 Sep 2026 04:30 PM`).
10. **Reports (`reports.html`)**: `POST /api/reports/generate` returned HTTP `201` (`RPT-2026-10479967`); `GET /api/reports/.../download` returned HTTP `200` with `content-type: application/pdf` and `content-disposition: attachment; filename="Rakshak_RPT-2026-10479967.pdf"`.
11. **Admin Audit Logs (`SYN-DL-ADM`, `audit.html`)**: Listed `Showing 1-6 of 6 logs` recording login/logout events.
12. **Viewer RBAC (`SYN-DL-VWR`)**: Blocked with `403 (Forbidden)` on `GET /api/audit` (`audit.html` & `admin.html`) and `POST /api/reports/generate` (`reports.html`).
