# RAKSHAK v3.0 — Phase 7 Route Authorization Results

## 1. Complete HTTP Endpoint Inventory Summary
- **Total Route Handler Files (`app/api/**/route.ts`):** `71`
- **Total Exported HTTP Methods:** `97` (`GET`: 49, `POST`: 37, `PATCH`: 5, `PUT`: 2, `DELETE`: 4)
- **Explicit Public Endpoint Allowlist (Documented Justification):**
  1. `POST /api/auth/login` — Unauthenticated officer credential verification (rate-limited/audited, rejects unknown users with `401`, no auto-provisioning).
  2. `POST /api/auth/onboard-request` — Public department onboarding intake form (creates pending intake artifact only; does not grant access or create officers/sessions).
  3. `GET /api/health` — Infrastructure liveness/readiness probe (`?probe=liveness` or DB connectivity check; returns sanitized status, no sensitive tenant data).
  4. `PUT`, `PATCH`, `DELETE /api/audit` & `PUT`, `PATCH`, `DELETE /api/evidence/[id]/custody` (`6` methods) — Static `405 Method Not Allowed` immutable-ledger guards (perform zero database operations).
- **Authenticated Tenant-Scoped Operations Wrapped in `withRlsSession`:** `58` route files (`72` HTTP handlers) execute inside `withTenantContext` (`set_authenticated_tenant_context(officerId, departmentId, sessionToken)` on PostgreSQL).
- **Authenticated Non-Tenant / Global Administrative Operations:** `auth/logout`, `auth/me`, `auth/onboard-requests` (`ADMIN`), `departments`, `officers`, `officers/[id]`, `legal/provisions`, `feedback`, `feedback/[id]`, `pilot-readiness`.

## 2. Phase 7 Verified Route Results (`tests/phase7.security.test.mjs` + `phase1`–`phase4`)

| Endpoint | Method | Unauthenticated | Insufficient Role / Cross-Dept | Authorized | Dept & Resource Isolation |
| --- | --- | --- | --- | --- | --- |
| `/api/clusters` | `POST` | `401` | `403` (`AUDITOR` / cross-dept) | `201` | Verified (`phase7`) |
| `/api/evidence/[id]/custody` | `GET` | `401` | `403`/`404` (cross-dept) | `200` | Verified (`phase7`, `browser`) |
| `/api/evidence/[id]/custody` | `POST` | `401` | `403`/`404` (`AUDITOR` / cross-dept) | `201` | Verified (`phase7`) |
| `/api/evidence/[id]/facts` | `GET` | `401` | `403`/`404` (cross-dept) | `200` | Verified (`phase7`) |
| `/api/facts/[id]` | `GET` | `401` | `403`/`404` (cross-dept) | `200` | Verified (`phase7`) |
| `/api/evidence?caseId=` | `GET` | `401` | `0` items & `0` counts for foreign `caseId` | `200` | Verified (`phase7`) |
| `/api/entities/links/[id]/review` | `POST` | `401` | `403`/`404` (cross-dept) | `200` | Verified (`phase7`) |
| `/api/clusters/[clusterId]/timeline` | `GET` | `401` | Foreign case events excluded (`0` leaked) | `200` | Verified (`phase7`) |
| `/api/reports/analytics` | `GET` | `401` | `403` (missing `reports:view`) | `200` | Verified scoped DB counts (`phase7`) |
| `/api/audit/export` | `GET` | `401` | `403` (`DEPT_ADMIN` lacking `audit:export`) | `200` (`AUDITOR`) | Verified + `null` IP (`phase7`) |
| `/api/cases`, `/api/cases/[caseId]` | `GET`/`POST`/`PATCH` | `401` | `403` | `200`/`201` | Verified (`phase1`, `phase3`, `phase4`, `phase7`, `browser`) |
| `/api/evidence/[id]/ocr`, `verify`, `download` | `GET`/`POST` | `401` | `403` | `200` | Verified (`phase1`, `phase2_2`, `phase4`) |

*Note: All 97 exported HTTP methods are cataloged in [RAKSHAK_PHASE6_ROUTE_AUTHORIZATION_MATRIX.md](file:///E:/Rakshak/RAKSHAK_PHASE6_ROUTE_AUTHORIZATION_MATRIX.md); routes without direct automated HTTP assertions in `phase1`–`phase7` remain marked for expanded test coverage in `PHASE7_REMAINING_ISSUES.md`.*
