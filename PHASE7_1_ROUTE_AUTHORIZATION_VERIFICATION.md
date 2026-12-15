# RAKSHAK v3.0 — Phase 7.1 Route Authorization Verification

## 1. Independent Route & Handler Recount
Executed independent static AST/regex scan across `E:\Rakshak\app\api` (`p71_inventory.mjs`):
- **Total Route Handler Files:** `71` (**PASS** — matches Phase 7 claim)
- **Total Exported HTTP Methods:** `97` (**PASS** — matches Phase 7 claim)
- **Tenant-Scoped Route Files (`withRlsSession`):** `58` (**PASS**)
- **Tenant-Scoped HTTP Handlers (`withRlsSession`):** `72` (**PASS**)
- **Non-`withRlsSession` HTTP Methods:** `25`

## 2. Classification of All 97 HTTP Methods

| Category | Count | Methods / Endpoints | Status |
| --- | --- | --- | --- |
| **A. Authenticated & Tenant-Scoped (`withRlsSession`)** | `72` | All `58` tenant-scoped route files (`cases/*`, `evidence/*`, `facts/*`, `entities/*`, `clusters/*`, `graph/*`, `timeline`, `communications`, `reports/*`, `dossiers/*`, `audit` GET, `audit/export` GET/POST, `access-grants/*`) | **PASS** |
| **B. Authenticated, Intentionally Not Tenant-Scoped** | `8` | `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/legal/provisions`, `GET/POST /api/feedback`, `GET/PATCH /api/feedback/[id]`, `GET/POST /api/pilot-readiness` | **PASS** |
| **C. Public Endpoint (Documented Justification)** | `3` | `POST /api/auth/login` (credential auth), `POST /api/auth/onboard-request` (public intake), `GET /api/health` (liveness/readiness probe) | **PASS** |
| **D. Administrative Endpoint (Role-Gated)** | `7` | `GET /api/auth/onboard-requests` (`ADMIN`), `GET/POST /api/departments` (`POST`: `ADMIN`), `GET/POST /api/officers`, `PATCH /api/officers/[id]`; plus `7` static `405` immutable-ledger guards (`POST/PUT/PATCH/DELETE /api/audit`, `PUT/PATCH/DELETE /api/evidence/[id]/custody`) | **PASS** (Note: `GET /api/departments` allows any authenticated officer) |
| **E. Background / System Operation** | `1` (internal) | Post-upload `runExtractionWorker` in `app/api/evidence/upload/route.ts` wrapped in `withTenantContext(basePrisma, ...)` via `setImmediate` | **PASS** |
| **F. Missing / Insufficient Authorization** | `0` | None found among Phase 7 remediated endpoints | **PASS** |

## 3. Independent Retest of Phase B & C Endpoints (`tests/phase7.security.test.mjs`)
Command: `node --import ./tests/register-paths.mjs --test tests/phase7.security.test.mjs` (`10/10` passed against `next start` connected as `rakshak_app_user`):
- `POST /api/clusters`: `401` unauth, `403` `AUDITOR`/cross-dept, `201` own-dept — **PASS**
- `GET/POST /api/evidence/[id]/custody`: `401` unauth, `403/404` cross-dept, `200`/`201` own-dept — **PASS**
- `GET /api/evidence/[id]/facts` & `GET /api/facts/[id]`: `401` unauth, `403/404` cross-dept, `200` own-dept — **PASS**
- `GET /api/evidence?caseId=`: `0` leaked items/counts — **PASS**
- `POST /api/entities/links/[id]/review`: `403/404` cross-dept, `200` own-dept — **PASS**
- `GET /api/clusters/[clusterId]/timeline`: Dept B events excluded — **PASS**
- `GET /api/reports/analytics`: `401` unauth, `200` scoped DB counts — **PASS**
- `GET/POST /api/audit/export`: `401` unauth, `403` `DEPT_ADMIN`, `200` `AUDITOR` with `null` IP — **PASS**
