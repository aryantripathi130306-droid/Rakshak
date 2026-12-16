# RAKSHAK v3.0 — Phase 7.1 Remaining Risks & Acceptance Assessment

## 1. Independent Acceptance Assessment
- **Phase 7 Code, Migration & Automated Security Architecture:** **PASS** — All Phase B/C authorization fixes, transaction-bound `withRlsSession` / `AsyncLocalStorage` / `SAVEPOINT` tenant isolation, UTC-safe timestamp comparison, and V2 OCR custody chaining are independently verified on isolated PostgreSQL databases running as `rakshak_app_user`.
- **Local Workstation `.env.local` Runtime:** **PARTIAL PASS** — `.env.local` still points to `postgres` on `rakshak_demo` (which has not had migration `12` applied). Before any staging/production cutover, `.env.local`/production env must use `rakshak_app_user` (`rolbypassrls = false`) with migration `12` applied.

## 2. Remaining Risks (Out of Scope for Phase 7)
1. **Unmigrated Legacy Graph Engine:** `GET /api/cases/[caseId]/graph` still uses `services/graphService.ts` instead of `lib/graphIntelligence.ts`.
2. **Upload & OCR Hardening:** Missing magic-byte MIME validation on upload, missing `{ max: 50 }` page limit & timeout in `pdf-parse` v2, synchronous OCR in `/ocr`, `/extract`, `/text`, and missing disk SHA-256 check in `/text` & `/extract`.
3. **Fake Fallback IPs in Other Routes:** `"103.45.67.89"` / `"127.0.0.1"` fallbacks remain in non-audit-export `logAuditEvent` call sites.
4. **Functional & DB Maintenance Gaps:** `cross-dept.js` not wired to `/api/access-grants`; `bootstrap_admin.mjs` and backup/restore scripts remain SQLite-only; `Case`/`Evidence` lack `@@index` declarations; external WORM hash anchoring / RFC 3161 TSA not yet implemented.
5. **Test Coverage Gap:** `tests/phase7.security.test.mjs` and `phase1`–`phase4` cover critical paths, while administrative/auxiliary endpoints (`departments`, `officers`, `access-grants` POST/revoke, `dossiers/[id]/*`) rely on static verification rather than dedicated HTTP test suites.
