# RAKSHAK v3.0 — Phase 5 Independent System Acceptance Report

**Assessment Role:** Independent Software Quality Assurance Lead, Senior Full-Stack Architect, DevOps Engineer & Security Auditor  
**Project:** RAKSHAK v3.0 (`e:\Rakshak`)  
**Acceptance Verdict:** **ACCEPTED FOR CONTROLLED DEMONSTRATION & FACULTY HANDOVER (SYNTHETIC DATA ONLY)**  
**Production Certification Status:** **NOT CERTIFIED FOR LIVE PRODUCTION** (pending independent third-party penetration test, TLS/reverse-proxy infrastructure, hardware WORM storage, Next.js security upgrade, and non-default production secrets).

---

## 1. Executive Summary

Independent verification across Phases 1–4 confirmed that the core backend security posture, PostgreSQL Row-Level Security (RLS) migrations, synthetic demo seeding (`npm run seed:demo`), canonical HTML/JS frontend (`public/frontend/pages/*.html`), forensic SHA-256 verification, offline OCR (`UTF-8`, `pdf-parse`, `Tesseract.js`), cross-case graph intelligence, UTC timeline normalization, PDF/JSON/ZIP reporting, audit logging, and pilot readiness/feedback workflows are operational and repeatable on isolated PostgreSQL databases.

All **34 automated tests** across 5 suites (`unit.test.mjs`, `phase1.security.test.mjs`, `phase2_2.ocr_pilot.test.mjs`, `phase3.backend.test.mjs`, `phase4.e2e.test.mjs`) passed on the final codebase, alongside `npm run build` and `tsc --noEmit`.

---

## 2. Discrepancies Found Between Earlier Documentation & Actual Implementation

| Area | Earlier Documentation / Report Claim | Actual Observed Behavior | Severity |
|---|---|---|---|
| **README Quick Start** ([README.md](file:///e:/Rakshak/README.md#L153-L165)) | Instructs `npx prisma migrate dev` + `npm run db:seed` (SQLite) and opening `dashboard.html` directly. Also references missing `scripts/verify_phase29_preflight.mjs`. | Authoritative PostgreSQL flow requires `npm run prisma:generate`, `node scripts/authoritative_migration_runner.mjs <db_name>`, and `ALLOW_DEMO_SEED=true npm run seed:demo`. Root `/` redirects to `login.html` (`401` redirects unauthenticated users). | **P2** |
| **Admin Bootstrap Script** ([scripts/bootstrap_admin.mjs](file:///e:/Rakshak/scripts/bootstrap_admin.mjs#L13-L16)) | Documented as PostgreSQL/production admin bootstrapper. | Imports `@prisma/client` (SQLite provider) instead of `@prisma/client-pg`, failing with `the URL must start with the protocol file:` when `DATABASE_URL` is `postgresql://...`. | **P2** |
| **Cross-Department Access UI** ([public/frontend/js/cross-dept.js](file:///e:/Rakshak/public/frontend/js/cross-dept.js)) | Listed as functional cross-department access grant workflow. | Backend `/api/access-grants` and `403` cross-department isolation work, but `cross-dept.html` still uses in-memory `CANONICAL_REQUESTS = []` and does not populate cases or submit to `/api/access-grants`. | **P2** |
| **Known Limitations Staleness** ([RAKSHAK_KNOWN_LIMITATIONS.md](file:///e:/Rakshak/RAKSHAK_KNOWN_LIMITATIONS.md)) | States PostgreSQL is not running on port 5432 and cites 526 pre-Phase-1 SQLite cases. | PostgreSQL 16 IS active on `127.0.0.1:5432`, and Phase 4 introduced `scripts/seed_demo.mjs` with deterministic synthetic fixtures. | **P3** |
| **External Demo Dataset** | `./rakshak_demo_dataset/` CSVs referenced in Phase 4 prompt. | Directory does not exist in `e:\Rakshak`; `scripts/seed_demo.mjs` is the self-contained canonical synthetic seeder. | **P2** |
| **Viewer Read on `/api/officers`** | Role restrictions verified for Viewer (`SYN-DL-VWR`). | Viewer is blocked (`403`) on `POST /api/officers`, `GET /api/audit`, and `POST /api/reports/generate`, but `GET /api/officers` returns `200` and `admin.html` renders a read-only directory. | **P3** |
| **Next.js `16.4.3` Security Nudge** | `next build` exits `1` on first invocation with an upstream security upgrade advisory (`next upgrade --agent=security`). | Succeeds on retry (`exit 0`), but Next.js `16.4.3` remains flagged for an upstream security patch. | **P1** |

---

## 3. Handover Package Deliverables

- [PHASE5_FEATURE_INVENTORY.md](file:///e:/Rakshak/PHASE5_FEATURE_INVENTORY.md) — Consolidated module, API, DB, test, and limitation matrix.
- [PHASE5_FRESH_SETUP_AND_RUNBOOK.md](file:///e:/Rakshak/PHASE5_FRESH_SETUP_AND_RUNBOOK.md) — Verified reproducible PostgreSQL setup and runbook.
- [PHASE5_SECURITY_ACCEPTANCE.md](file:///e:/Rakshak/PHASE5_SECURITY_ACCEPTANCE.md) — Security control audit, regression results, and open security gates.
- [PHASE5_FUNCTIONAL_AND_PERFORMANCE_REPORT.md](file:///e:/Rakshak/PHASE5_FUNCTIONAL_AND_PERFORMANCE_REPORT.md) — 12-workflow browser acceptance results and latency/concurrency benchmarks.
