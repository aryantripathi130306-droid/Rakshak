# RAKSHAK v3.0 — Phase 6 Prioritized Remediation Plan

## Priority 0 — Critical (Immediate Security & Isolation Blockers)

1. **Close Unauthenticated Endpoints & Auth Bypass Guards**
   - `POST /api/clusters` (`app/api/clusters/route.ts:61-101`): Add `requireAuth` + `canAccessCaseAsync` for every `caseId`.
   - `GET /api/evidence/[id]/custody` (`app/api/evidence/[id]/custody/route.ts:17-83`): Add `requireEvidenceAccess(request, id, "read:metadata")`.
   - `GET /api/evidence/[id]/facts` (`app/api/evidence/[id]/facts/route.ts:18-59`) & `GET /api/facts/[id]` (`app/api/facts/[id]/route.ts:18-65`): Fail closed with `401` when `!auth || !auth.officer` instead of wrapping checks in `if (auth && auth.officer)`.
2. **Activate Real PostgreSQL RLS Enforcement**
   - Switch runtime DB user from `postgres` superuser to `rakshak_app_user` (`rolbypassrls = false`).
   - Update `lib/tenantContext.ts:36` to call the 3-argument `set_authenticated_tenant_context(officerId, departmentId, sessionToken)` and wire `withTenantContext` into API routes.
   - Fix timezone comparison in a new PG migration: `"expiresAt" > (NOW() AT TIME ZONE 'UTC')`.

## Priority 1 — High (IDOR, Cross-Department Leakage & Forensic Integrity)

3. **Fix Cross-Department IDORs & Filter Bypasses**
   - `GET /api/evidence` (`app/api/evidence/route.ts:45-59`): Merge `caseId` filter with `getDepartmentScopeFilter(auth.officer)` via `AND` instead of overwriting `whereConditions.case`.
   - `POST /api/evidence/[id]/custody` (`app/api/evidence/[id]/custody/route.ts:85-167`): Enforce `canAccessEvidenceAsync` and `hasPermission`.
   - `POST /api/entities/links/[id]/review` (`lib/entityReview.ts:112-208`): Enforce `canAccessCaseAsync` on `sourceCaseId`/`targetCaseId`.
   - `GET /api/clusters/[clusterId]/timeline` (`services/clusterService.ts:136-145`): Include `caseId` on returned events so `canAccessCaseAsync` filtering cannot be bypassed.
   - `GET /api/reports/analytics` (`app/api/reports/analytics/route.ts`): Scope all queries by department and remove hardcoded `|| 12`, `|| 42`, `|| 242` fallbacks.
   - `GET/POST /api/audit/export` (`app/api/audit/export/route.ts`): Apply department scoping for non-global roles.
4. **Eliminate Fake Fallback IPs & Non-Transactional Custody Gaps**
   - Remove `"103.45.67.89"` and `"127.0.0.1"` fallbacks across all 25+ `logAuditEvent` call sites; record `null` when client IP is unavailable.
   - Wrap upload `evidence.create` + initial custody events, `verifyEvidenceIntegrityAsync`, and download auto-quarantine in `$transaction`.
   - Verify disk SHA-256 in `GET /api/evidence/[id]/text` and `POST /api/evidence/[id]/extract`; order `custodyEvents` by `sequenceNumber` in `GET /api/evidence/[id]`.
5. **Consolidate Graph Engine & Fix OCR/PDF Safety**
   - Migrate `GET /api/cases/[caseId]/graph` to `lib/graphIntelligence.ts` (`resolveAuthorizedGraph`) and retire `services/graphService.ts`.
   - Add `{ max: 50 }` page limit and timeout to `pdf-parse` v2 (`lib/ocrPipeline.ts:239-243`, `services/ocrService.ts:264-269`), terminate Tesseract workers on timeout, and validate magic bytes on upload.

## Priority 2 — Medium (Functional Gaps, Sessions & Reliability)

6. **Session & Auth Hardening**
   - Remove `token` from `/api/auth/login` JSON response and remove legacy `localStorage.getItem('rakshak_token')` reads; derive cookie `Max-Age` from `SESSION_TTL_HOURS`; require `SESSION_SECRET` in production if configured for signing.
7. **Functional Completions**
   - Wire `public/frontend/js/cross-dept.js` to `/api/access-grants` and `/api/access-grants/[id]/revoke`.
   - Update `scripts/bootstrap_admin.mjs` and `scripts/backup_evidence_db.mjs` / `restore_evidence_db.mjs` to support `@prisma/client-pg` and PostgreSQL (`pg_dump`/`pg_restore`).
   - Implement genuine binary PDF export for `/api/cases/[caseId]/dossier/export` (`format: "PDF"`) and `/api/dossiers/[id]/export`.
   - Clearly label audio transcription/translation as unavailable in `vault.js`/`comms.js` and remove/disable unbacked CSV import modal stubs in `graph.html` / `entities.js`.
8. **Database Indexes, CI & Engineering Hygiene**
   - Add `@@index` on `Case` (`departmentId`, `status`, `createdAt`, `incidentType`) and `Evidence` (`caseId`, `sha256Hash`, `status`, `uploadedAt`).
   - Move OCR to a durable async job queue, remove duplicate `lib/prismaPg.ts`, and run `npm test` + PG security tests in CI.
