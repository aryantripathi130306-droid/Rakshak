# RAKSHAK v3.0 — Phase 5 Security Acceptance

> [!WARNING]
> **No Production Certification:** Passing internal automated and manual security checks does **not** constitute production certification. Live deployment requires an independent third-party security assessment, TLS termination, hardware WORM storage, Next.js upgrade, and vaulted production secrets.

## 1. Security Control Verification Matrix

| Security Control | Verification Result | Evidence |
|---|---|---|
| **Authentication & Fail-Closed Sessions** | **PASS** | Unauthenticated requests to all 19+ sensitive endpoints return `401`; invalid, malformed, and revoked tokens return `401` (`phase1.security.test.mjs` Tests A, C). |
| **Role-Based Access Control (RBAC)** | **PASS** | `VIEWER` blocked (`403`) on write/export/extract/verify/audit/report generation/officer creation (`phase1.security.test.mjs` Test D, Browser WF 9). |
| **Department Tenancy & Cross-Case Isolation** | **PASS** | Cross-department case/evidence/entity/graph requests return `403` (`phase1.security.test.mjs` Test E, `phase3.backend.test.mjs` Test 5, Browser WF 4 & 11). |
| **Session Expiration (`SESSION_TTL_HOURS`)** | **PASS** | Expired sessions rejected (`phase3.backend.test.mjs` Test 6). |
| **CSRF Origin & Cookie Protections** | **PASS** | Cross-origin mutating requests rejected (`phase3.backend.test.mjs` Test 6); `HttpOnly` session cookies used. |
| **Evidence Binary & Dossier Export IDOR** | **PASS** | Evidence downloads and ZIP/PDF dossier exports enforce `canAccessCaseAsync()` + `report:export` + department checks (`phase1.security.test.mjs` Tests F, G, H, I). |
| **File Upload Validation & Server SHA-256** | **PASS** | Server computes and verifies SHA-256 against stored bytes (`unit.test.mjs`, `phase4.e2e.test.mjs` Test 2, Browser WF 2/6). |
| **Production Secret Requirements** | **PASS** | Fail-closed behavior when critical HMAC/session secrets are missing (`phase3.backend.test.mjs` Test 6). |
| **Audit Log Protection** | **PASS** | Viewer blocked (`403`) from `/api/audit`; combined filter & department scoping enforced (`phase3.backend.test.mjs` Test 4, Browser WF 8/9). |

## 2. Automated Security & Regression Suite Execution (Phase 5)

| Suite | Result | Counts |
|---|---|---|
| `npm test` (`tests/unit.test.mjs`) | **PASS** | `8/8` pass |
| `tests/phase1.security.test.mjs` | **PASS** | `9/9` pass |
| `tests/phase2_2.ocr_pilot.test.mjs` | **PASS** | `4/4` pass |
| `tests/phase3.backend.test.mjs` | **PASS** | `7/7` pass |
| `tests/phase4.e2e.test.mjs` | **PASS** | `6/6` pass |

## 3. Remaining Security Limitations

1. **Next.js `16.4.3` Upstream Security Advisory (`P1`)**: `next build` reports a known security vulnerability in `16.4.3` and recommends `next upgrade --agent=security`.
2. **`GET /api/officers` Read Visibility (`P3`)**: Returns `200` to `VIEWER` role while officer mutations (`POST/PATCH/DELETE`) enforce `403`.
3. **Hardware WORM & TLS (`P1` for Production)**: `/api/health` reports `isHardwareWormCompliant: false` and `releaseAuthorization.authorized: false` in local staging.
4. **No ESLint Static Security Linting (`P2`)**: ESLint is not configured in `package.json`.
