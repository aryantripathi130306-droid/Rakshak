# RAKSHAK v3.0 — Phase 6 Authentication & Session Security Audit

## Summary of Verification (Items A–K)

| Item | Topic | Classification | Summary |
| --- | --- | --- | --- |
| A | `rakshak_token` in `localStorage` | **PARTIALLY IMPLEMENTED** | `loginOfficer()` removes `rakshak_token`, but 5 frontend JS files still read `localStorage.getItem('rakshak_token')` and `login/route.ts` still returns `token` in JSON body. |
| B | `HttpOnly` session cookies | **ALREADY FIXED** | `HttpOnly; SameSite=Lax; Path=/` cookie (`rakshak_session`) is set and sent via `credentials: 'include'` (5 `fetch()` calls in `admin.js` omit `credentials: 'include'`). |
| C | Hardcoded demo credentials in frontend | **ALREADY FIXED** | No passwords or secrets in `public/frontend/`; only non-secret UI fallback display strings in `legal.js:22-24` and docs in `pilot-readiness.js`. |
| D | Auto-provisioning admin on login | **ALREADY FIXED** | `app/api/auth/login/route.ts:28-53` rejects unknown identifiers with HTTP `401`. |
| E | PostgreSQL admin bootstrap | **CONFIRMED** | `scripts/bootstrap_admin.mjs:13` imports SQLite `@prisma/client` and defaults to `file:./prisma/dev.db`; fails on `postgresql://`. |
| F | `SESSION_TTL_HOURS` expiry | **PARTIALLY IMPLEMENTED** | Server DB `OfficerSession.expiresAt` uses `SESSION_TTL_HOURS` (`services/authService.ts:79-88`), but `login/route.ts:143` hardcodes cookie `Max-Age=86400`. |
| G | `localhost` CSRF exceptions in prod | **ALREADY FIXED** | `services/authService.ts:178-180` gates `localhost`/`127.0.0.1` exception behind `process.env.NODE_ENV !== "production"`. |
| H | Secure production cookie flags | **ALREADY FIXED** | `login/route.ts:137-144` & `logout/route.ts:32-39` set `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production (unless `ALLOW_INSECURE_COOKIES=true`). |
| I | Failed/expired session revocation | **ALREADY FIXED** | `authenticateOfficer()` enforces `revoked: false`, `expiresAt > now`, `status === "ACTIVE"`; `logout` sets `revoked: true` and `Max-Age=0`. |
| J | Mandatory HMAC secrets in prod | **PARTIALLY IMPLEMENTED** | `RAKSHAK_ENTITY_DIGEST_SECRET` throws in prod (`lib/entityResolution.ts:512-515`), but `SESSION_SECRET` in `lib/env.ts:106` is optional if unset. |
| K | Fake fallback IP addresses in audits | **CONFIRMED** | `"103.45.67.89"` appears in 19+ API route locations and `"127.0.0.1"` in 7+ locations (`upload`, `examine`, `transfer`, `transition`, `facts/review`, `evidenceLifecycle.ts`, `bootstrap_admin.mjs`). |

---

## Detailed Findings

### AUTH-01: Legacy `rakshak_token` Reads & Token Exposure in Login JSON
- **Classification:** `PARTIALLY IMPLEMENTED`
- **Category:** Authentication & Session Security
- **Severity:** Medium
- **Affected file:** `app/api/auth/login/route.ts`, `public/frontend/js/api.js`, `admin.js`, `cross-dept.js`, `entities.js`, `graph.js`
- **Affected function:** `POST` (`login/route.ts:115`), `apiFetch` (`api.js:38-45`), `getAuthHeaders` (`graph.js:22-26`)
- **Exact code location:** `app/api/auth/login/route.ts:115`; `public/frontend/js/api.js:38-45, 756-757`; `public/frontend/js/admin.js:932-934`; `cross-dept.js:118-120`; `entities.js:190-192`; `graph.js:22-26`
- **Original claim:** Session tokens (`rakshak_token`) are stored in `localStorage`.
- **Actual implementation:** `loginOfficer()` removes `rakshak_token` from `localStorage`, but `POST /api/auth/login` still returns `token` in the JSON response body and 5 frontend JS files still check `localStorage.getItem('rakshak_token')`.
- **Verification method:** Static code inspection.
- **Observed result:** Write removed; read paths and JSON token exposure remain.
- **Root cause:** Incomplete migration from Bearer `localStorage` tokens to `HttpOnly` cookie sessions.
- **Technical impact:** Any future script/extension writing `rakshak_token` or reading the login response body weakens `HttpOnly` XSS isolation.
- **Recommended correction:** Remove `token` from `/api/auth/login` JSON response for browser clients and delete all `localStorage.getItem('rakshak_token')` branches.
- **Required regression test:** Assert `/api/auth/login` sets `HttpOnly` cookie without exposing `token` to browser UI, and frontend requests succeed with `credentials: 'include'` only.

### AUTH-02: Cookie `Max-Age=86400` Hardcoded Regardless of `SESSION_TTL_HOURS`
- **Classification:** `PARTIALLY IMPLEMENTED`
- **Category:** Session Management
- **Severity:** Low
- **Affected file:** `app/api/auth/login/route.ts`
- **Affected function:** `POST`
- **Exact code location:** `app/api/auth/login/route.ts:143` vs `services/authService.ts:79-88`
- **Original claim:** `SESSION_TTL_HOURS` does not control real session expiry.
- **Actual implementation:** DB `OfficerSession.expiresAt` honors `SESSION_TTL_HOURS`, but the `Set-Cookie` header hardcodes `Max-Age=86400`.
- **Verification method:** Static code inspection.
- **Observed result:** If `SESSION_TTL_HOURS > 24`, the browser drops the cookie at 24h while the DB session remains active.
- **Root cause:** `Max-Age` was not derived from `SESSION_TTL_HOURS * 3600`.
- **Technical impact:** Premature browser logout when `SESSION_TTL_HOURS > 24`.
- **Recommended correction:** Compute `Max-Age` dynamically from `expiresAt`.
- **Required regression test:** Set `SESSION_TTL_HOURS=48` and verify `Set-Cookie` `Max-Age=172800`.

### AUTH-03: Fake Fallback IP Addresses Written to Forensic `AuditLog`
- **Classification:** `CONFIRMED`
- **Category:** Forensic Audit Integrity
- **Severity:** High
- **Affected file:** 19 API routes (`"103.45.67.89"`) + 5 API routes & `lib/evidenceLifecycle.ts:423` & `scripts/bootstrap_admin.mjs:77` (`"127.0.0.1"`)
- **Affected function:** Route handlers calling `logAuditEvent`
- **Exact code location:** e.g., `app/api/audit/export/route.ts:56,160`, `app/api/evidence/[id]/download/route.ts:162`, `app/api/evidence/upload/route.ts:267`
- **Original claim:** Fake fallback IP addresses are written into forensic audit records.
- **Actual implementation:** When `x-forwarded-for` is absent, routes fabricate `"103.45.67.89"` or `"127.0.0.1"` instead of `null`.
- **Verification method:** Repo-wide grep and direct file read.
- **Observed result:** Confirmed across 25+ locations.
- **Root cause:** Legacy mock IP fallback left in place.
- **Technical impact:** Corrupts evidentiary/forensic provenance in `AuditLog` with fabricated public IP `"103.45.67.89"`.
- **Recommended correction:** Centralize IP extraction (`x-forwarded-for` / `x-real-ip` / `null`) and never fabricate an IP address.
- **Required regression test:** Execute authenticated requests without `x-forwarded-for` and assert `AuditLog.ipAddress` is `null` (never `"103.45.67.89"`).
