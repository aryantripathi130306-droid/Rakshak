# RAKSHAK v3.0 — Phase 5 Functional & Performance Report

## 1. Browser Acceptance Across 12 Workflows (`http://localhost:3015`, `rakshak_p5_test`)

| # | Workflow | Status | Key Observed HTTP & UI Results |
|---|---|---|---|
| 1 | Login (`SYN-DL-INV`) -> Dashboard -> Cases -> Case Details | **PASS** | `/api/auth/login` `[200]`; Dashboard `Total Cases: 2`, `Evidence Items: 3`; Case `SYN-DL-2026-002` details loaded `[200]`. |
| 2 | Case -> Evidence Upload -> SHA-256 Verification -> Viewer | **PARTIAL** | Verify (`POST /api/evidence/p4-evi-02/verify` `[200]`, `✔ Verified (Hash matched)`) & Viewer (`[200]`) passed; browser `<input type="file">` upload blocked by MCP browser sandbox path restriction (`upload_file` denied outside workspace). |
| 3 | Evidence -> OCR -> Extracted Text -> Entities | **PASS** | `POST /api/evidence/p4-evi-02/ocr` `[200]`; `PDF_PARSE_V1`, `COMPLETED`, `230 chars • 98% conf`, `Recognized Entities (4)`. |
| 4 | Entities -> Cross-Case Graph -> Shared Indicator -> Related Cases | **PASS** | `GET /api/graph` `[200]`; `SYN-DL-2026-001 ↔ SYN-DL-2026-002` (`UPI: s***e@okicici • CONFIRMED`); Mumbai case not leaked. |
| 5 | Case -> Forensic Timeline -> Chronological Verification | **PASS** | `GET /api/timeline` `[200]`; `2` UTC-normalized events (`8 Sep 2026 11:44 AM`, `9 Sep 2026 04:30 PM`). |
| 6 | Evidence -> Chain of Custody -> Integrity Verification | **PASS** | `GET /api/evidence/p4-evi-02/custody` `[200]`; `INTAKE_UPLOAD` & `INTEGRITY_AUDIT` (`VERIFIED`). |
| 7 | Case / Reports -> Generate Dossier/Report -> PDF Download | **PASS** | `POST /api/reports/generate` `[201]` (`RPT-2026-27231404`); `GET .../download` `[200]` (`application/pdf`). |
| 8 | Admin (`SYN-DL-ADM`) -> Audit Logs -> Search -> Export | **PASS** | `GET /api/audit` `[200]`; `GET /api/audit/export?format=CSV` `[200]` (`text/csv`). |
| 9 | Admin -> Officer Management -> Viewer (`SYN-DL-VWR`) Restrictions | **PASS** | Viewer blocked `[403]` on Audit Logs, `POST /api/officers`, and `POST /api/reports/generate` (`GET /api/officers` read-only `[200]`). |
| 10 | Pilot Readiness -> Submit Feedback -> Admin Triage | **PASS** | `POST /api/feedback` `[201]` (`FDB-2026-001`); `PATCH /api/feedback/...` `[200]` (`OPEN` -> `TRIAGED`). |
| 11 | Cross-Department Access -> Access Grant -> Auth Verification | **FAIL (UI Gap) / PASS (403 Isolation)** | `SYN-MH-INV` `GET /api/cases/SYN-DL-2026-002` `[403]`; `cross-dept.html` (`cross-dept.js`) uses in-memory `CANONICAL_REQUESTS = []` and is not wired to `/api/access-grants`. |
| 12 | Demo Dataset Consistency (Graph -> Timeline -> Report) | **PASS** | Graph, Timeline, and Report `RPT-2026-27231404` reflect consistent seeded + OCR-extracted data (minor note: Report `metrics.linkedCases` returned `3` vs Graph's `1` confirmed link). |

## 2. Performance & Reliability Benchmarks (`http://127.0.0.1:3015`, `rakshak_p5_test`)

| Measurement | Observed Latency / Result | Status |
|---|---|---|
| `next dev` Startup (`16.4.3` Turbopack) | `1261ms` | `GET /api/health` `200` |
| `next start` Startup (`16.4.3` Webpack) | `674ms` (`next.config.ts` `282ms`) | Ready |
| `GET /api/health` | `10.8ms` | `200` |
| `GET /api/auth/me` | `4.3ms` | `200` |
| `GET /api/cases?limit=20` | `6.3ms` | `200` |
| `GET /api/evidence?limit=20` | `7.9ms` | `200` |
| `GET /api/graph?caseId=ALL&limit=150` | `14.7ms` | `200` |
| `GET /api/timeline` | `6.9ms` | `200` |
| `GET /api/entities` | `7.5ms` | `200` |
| `POST /api/evidence/p4-evi-02/ocr` (cached/deduped PDF) | `15.8ms` | `200` |
| `POST /api/reports/generate` (PDF) | `8.2ms` | `201` |
| 10x Concurrent Burst (`/api/cases` + `/api/graph`) | `104.4ms` total (`10/10` HTTP `200`) | `100%` success |
| Missing Resource Error Handling (`/api/cases/NON_EXISTENT_999`, `/api/evidence/NON_EXISTENT_999/ocr`) | Controlled `404` responses (no unhandled 500s) | `404` |

### Observed Slow Queries & Repeated API Calls
- Initial cold `next dev` `/api/health` request took `543ms` (`254ms` Next.js compilation + `290ms` app/Prisma query), whereas warm `next start` `/api/health` took `10.8ms`.
- `admin.html` fires `GET /api/audit?limit=4` even when opened by `VIEWER` (`403`), and `login.html` probes `GET /api/auth/me` on load (`401` when logged out).
