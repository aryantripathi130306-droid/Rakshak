# RAKSHAK v3.0 — Phase 2.1 Browser Test Results

**Date:** 2026-12-12  
**Target:** `http://localhost:3000` (`npm run start` -> `rakshak_p2_1_c9aade`)  
**Browser Recording:** `recording.mp4` / `recording_2.mp4` (in conversation artifacts)

---

## 1. HTTP Status & Redirect Parameter Preservation (All 18 Pages + `/`)

| URL | HTTP Status | Redirect / Observed Behavior | Result |
|---|---|---|---|
| `/` | `307` | Redirects to `/frontend/pages/login.html` | **PASS** |
| `/frontend/pages/login.html` | `200` | Renders Officer Login; invalid login (`BADGE-BAD`) shows `401` alert | **PASS** |
| `/frontend/pages/dashboard.html` | `200` | Renders metrics (`Total Cases: 1`, `Evidence: 1`, `Entities: 1`) | **PASS** |
| `/frontend/pages/cases.html` | `200` | Lists `CASE-P21-DL-c9aade`; `1440x900` overflow fixed & re-verified | **PASS** |
| `/frontend/pages/case-detail.html?id=CASE-P21-DL-c9aade` | `200` | Redirects to `cases.html?caseId=CASE-P21-DL-c9aade`; loads case details | **PASS** |
| `/frontend/pages/evidence.html` | `200` | Lists `chat_exhibit_c9aade.txt`; SHA-256 verify works | **PASS** |
| `/frontend/pages/evidence-viewer.html?id=055ad383-...` | `200` | Redirects to `evidence.html?id=055ad383-...`; opens inspector | **PASS** |
| `/frontend/pages/index.html` | `200` | Loads Digital Evidence Management vault directly | **PASS** |
| `/frontend/pages/entities.html` | `200` | Lists `mulec9aade@okicici`; pagination `"Showing 1–1 of 1 entities"` | **PASS** |
| `/frontend/pages/graph.html` | `200` | Renders `CASE-P21-DL-c9aade` & `Syndicate-c9aade` cluster | **PASS** |
| `/frontend/pages/timeline.html` | `200` | Chronological events + `"UPI"` filter narrows to `1 events` | **PASS** |
| `/frontend/pages/reports.html` | `200` | Generates `RPT-2026-91102978` (`201`) and downloads (`200`) | **PASS** |
| `/frontend/pages/legal.html` | `200` | Redirects to `/frontend/pages/reports.html` | **PASS** |
| `/frontend/pages/comms.html` | `200` | Redirects to `/frontend/pages/evidence.html` | **PASS** |
| `/frontend/pages/cross-dept.html` | `200` | Loads departments (`200`), onboard requests (`200` for Admin), grant modal | **PASS** |
| `/frontend/pages/admin.html` | `200` | Loads 4 officers; Role Management modal opens | **PASS** |
| `/frontend/pages/audit.html` | `200` | Loads logs, search works, Admin export `200` (`403` for Supervisor), pagination `"Showing 1-9 of 9 logs"` | **PASS** |
| `/frontend/pages/pilot-readiness.html` | `200` | Redirects to `/frontend/pages/admin.html` | **PASS** |
| `/frontend/pages/onboard-request.html` | `200` | Redirects to `/frontend/pages/cross-dept.html?action=onboard` | **PASS** |

---

## 2. Functional Workflows A–J

| Workflow | Description | Result | Notes |
|---|---|---|---|
| **A** | Login -> Dashboard -> Open Case -> Case Details | **PASS** | Verified end-to-end as `P21-SUP-c9aade` |
| **B** | Evidence -> Verify SHA-256 -> View Evidence | **PASS** | `Verify Integrity (SHA-256)` succeeded (`78fca299…7434333c`); upload modal verified (actual file upload not executed in browser; tested via API) |
| **C** | Evidence -> Trigger OCR -> Verify Extracted Text | **PARTIAL / NO UI TRIGGER** | Extracted entities (`mulec9aade@okicici`, 98%) display in `Analysis` tab, but **no manual OCR/Extract trigger button exists in the Evidence Inspector UI** |
| **D** | Graph -> Inspect Shared Entities -> Connected Cases | **PASS** | Graph & Entity Explorer rendered `mulec9aade@okicici` linked to `CASE-P21-DL-c9aade` |
| **E** | Timeline -> Filter Events -> Chronological Ordering | **PASS** | `8 Sep 2026` -> `9 Sep 2026` chronological order; `"UPI"` filter narrowed to 1 event |
| **F** | Reports -> Generate Report -> Download Report | **PASS** | `POST /api/reports/generate [201]` + `GET /api/reports/:id/download [200]` |
| **G** | Audit Logs -> Search Records -> Export Logs | **PASS (Admin) / 403 (Sup)** | RBAC enforced: Supervisor blocked (`403`), Admin export succeeded (`200`) |
| **H** | Admin -> Manage Officers -> Role Restrictions | **PASS** | 4 officers loaded; Role Management modal opened |
| **I** | Cross-Dept -> Create Access Grant UI | **PASS** | `Request Cross-Department Access` modal opened; departments & grants loaded |
| **J** | Pilot Readiness -> Submit Feedback | **NOT REACHABLE VIA UI** | `pilot-readiness.html` redirects to `admin.html`, which has no Pilot Feedback submission UI |

---

## 3. Responsiveness & Error Handling

- **Desktop (`1440x900`):** **PASS** on `dashboard.html` and `cases.html` (after `cases-neumorphic.css` fix).
- **Tablet (`768x1024`):** **PASS** on `dashboard.html` and `cases.html`.
- **Mobile (`375x812`):** **PARTIAL** — main content stacks cleanly, but top header right-side user pill/avatar clips slightly at `375px` width.
- **Error Handling & Session:** Invalid login (`BADGE-BAD`) displays `401` error banner; logout redirects to `login.html?loggedOut=1` and clears session.
