# RAKSHAK v3.0 — Phase 2 Frontend Architecture Report

**Date:** 2026-12-12  
**Canonical Frontend:** `public/frontend/` (18 HTML pages, 21 JS controllers, 15 CSS files)  
**Retired / Shadowed Frontend:** `components/` (12 React components, unreferenced by `app/page.tsx`)

---

## 1. Canonical Frontend Inventory (`public/frontend/`)

### Active Core Pages
| HTML Page | JS Controller | Backend APIs | Status |
|---|---|---|---|
| `login.html` | `login.js` | `/api/auth/login`, `/api/auth/me` | Active (Auth Gate) |
| `dashboard.html` | `dashboard.js` | `/api/cases`, `/api/evidence`, `/api/entities`, `/api/clusters` | Active |
| `cases.html` | `cases.js` | `/api/cases`, `/api/cases/[caseId]`, `/api/cases/[caseId]/timeline`, `/api/cases/[caseId]/evidence` | Active |
| `evidence.html` (+ `index.html`) | `evidence.js` | `/api/evidence`, `/api/evidence/upload`, `/api/evidence/[id]`, `/custody`, `/verify`, `/download` | Active |
| `entities.html` | `entities.js` | `/api/entities`, `/api/entities/[id]` | Active |
| `graph.html` | `graph.js` | `/api/graph`, `/api/graph/path`, `/api/clusters`, `/api/entities/links/[id]/review` | Active |
| `timeline.html` | `timeline.js` | `/api/timeline`, `/api/cases/[caseId]/timeline` | Active (Fixed `updateMetricsDisplay`) |
| `reports.html` | `reports.js` | `/api/reports`, `/api/reports/generate`, `/api/reports/[id]`, `/download`, `/api/cases` | Active |
| `cross-dept.html` | `cross-dept.js` | `/api/departments`, `/api/access-grants`, `/api/auth/onboard-requests` | Active (Guarded admin-only onboard fetch) |
| `admin.html` | `admin.js` | `/api/officers`, `/api/officers/[id]`, `/api/audit` | Active (Fixed `updateSummaryMetrics`) |
| `audit.html` | `audit.js` | `/api/audit`, `/api/audit/export` | Active |

### Consolidated Redirect Pages (Preserved for Backward-Compatible URLs)
- `case-detail.html` -> redirects to `cases.html?caseId=...`
- `evidence-viewer.html` -> redirects to `evidence.html?id=...`
- `legal.html` -> redirects to `reports.html` (Section 63 BSA Dossier & Legal Matrix)
- `comms.html` -> redirects to `evidence.html`
- `pilot-readiness.html` -> redirects to `admin.html`
- `onboard-request.html` -> redirects to `cross-dept.html?action=onboard`
- Unused legacy JS controller: `public/frontend/js/vault.js` (not referenced by any HTML page).

---

## 2. Shadowed React Components & `lib/mock-data.ts` Audit

- **Unused / Retired React Components (`components/`):** `InvestigationDashboard.tsx`, `EvidenceInspector.tsx`, `Header.tsx`, `Sidebar.tsx`, `CaseClusterView.tsx`, `CommIntelView.tsx`, `EvidenceVault.tsx`, `GraphView.tsx`, `LegalMatrix.tsx`, `TimelineView.tsx`, `EntityChip.tsx`, `HashDisplay.tsx`.
- **Mock Data Imports:** All 10 imports of `lib/mock-data.ts` in UI code were exclusively inside `components/`. **Zero** files in `public/frontend/` or `app/api/` import `lib/mock-data.ts`.
- **Functional Parity:** All investigative capabilities from the shadowed React prototype (Evidence Vault, Custody Chain, Timeline, Syndicate Graph & Clusters, Legal/Dossier Export) are implemented against live PostgreSQL/Prisma APIs in `public/frontend/`.

---

## 3. Next.js Routing & Layout Stabilization

- **[app/page.tsx](file:///e:/Rakshak/app/page.tsx):** Replaced `<InvestigationDashboard />` with Next.js App Router `redirect("/frontend/pages/login.html")`. This establishes a single maintainable root route and prevents `@xyflow/react/dist/style.css` and `lib/mock-data.ts` from being bundled into `/`.
- **[next.config.ts](file:///e:/Rakshak/next.config.ts):** Removed the redundant `redirects()` block while preserving global security headers and `/api/*` CORS headers.
- **[public/frontend/js/layout.js](file:///e:/Rakshak/public/frontend/js/layout.js):** Removed the disabled `System Settings (SOON)` placeholder button and hardcoded fallback officer strings (`SI R.S. Meena (CCB-1147)` / `Cyber Crime Branch · Chandigarh`).
