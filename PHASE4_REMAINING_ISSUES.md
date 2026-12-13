# RAKSHAK v3.0 — Phase 4 Remaining Issues

> [!IMPORTANT]
> **Not Production-Ready**: Phase 4 validated synthetic dataset integration and E2E workflows in isolated local PostgreSQL environments. Production deployment requires external security sign-off, production environment provisioning, and real-world dataset governance.

## 1. Unresolved / Observed Items

| Severity | Item | Observed Behavior | Notes |
|---|---|---|---|
| **P2 (Medium)** | Missing external `./rakshak_demo_dataset/` CSV/JSON bundle | `./rakshak_demo_dataset/` and `*.csv` files do not exist in `e:\Rakshak`. | Synthetic seeding was implemented via `scripts/seed_demo.mjs` (`npm run seed:demo`) with real on-disk byte fixtures (`TXT`, `PDF`, `PNG`) instead of inventing unrequested CSV files. |
| **P2 (Medium)** | `ADMIN` cross-department evidence count on `dashboard.html` | When logged in as `SYN-DL-ADM` (`ADMIN` role in `SYN-DL-01`), `dashboard.html` displayed `Evidence Items: 4` and included `syn_mumbai_log.txt` in Recent Evidence, whereas `SYN-DL-INV` and `SYN-DL-VWR` saw `3`. | `GET /api/evidence` permits `ADMIN` role cross-department listing visibility. Confirm whether `ADMIN` should be strictly department-scoped on evidence listing or if `ADMIN` is intentionally multi-department. |
| **P3 (Low)** | `VIEWER` UI access to `admin.html` officer directory | Under `SYN-DL-VWR`, `GET /api/audit?limit=4` correctly returned `403 (Forbidden)`, while `admin.html` still rendered the officer directory via `GET /api/officers` (`200`). | Officer write mutations remain RBAC-protected on the backend, but `admin.html` should redirect or hide admin views for `VIEWER` on the client. |
| **P3 (Low)** | `cases.html` Evidence tab link path | Clicking the `Evidence` tab on `cases.html?caseId=SYN-DL-2026-001` navigated to `/frontend/pages/index.html?caseId=SYN-DL-2026-001` (which filtered correctly to the 2 exhibits for that case) rather than `evidence.html`. | Functional, though routing directly to `evidence.html?caseId=...` would be cleaner. |
| **P3 (Low)** | Entity list filter/visibility check on `entities.html` | `entities.html` showed `6` Delhi entities (`syn.mule`, `919811000901`, `+919811000901`, `syn.mule@okicici` variants) while `ops.syn@example.invalid` (seeded on `SYN-DL-2026-001` & `SYN-MH-2026-001`) did not appear in those 6 rows on `entities.html` (though `EMAIL (1)` appeared in `graph.html`). | Verify `GET /api/entities` deduplication/grouping rules across `CaseEntity` vs `ExtractedFact`. |
