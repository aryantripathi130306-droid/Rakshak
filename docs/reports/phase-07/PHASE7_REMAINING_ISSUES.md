# RAKSHAK v3.0 — Phase 7 Remaining Issues

The following Phase 6 audit findings remain open (deferred outside Phase 7's critical security, RLS, and forensic access scope) and must be addressed before any production deployment:

1. **Duplicate Graph Engine (`services/graphService.ts`):** `GET /api/cases/[caseId]/graph` still uses legacy `services/graphService.ts` (unmasked identifiers, heuristic `riskScore`, hardcoded demo names) instead of `lib/graphIntelligence.ts`.
2. **File Upload & OCR Hardening:**
   - No magic-byte MIME validation on `POST /api/evidence/upload`.
   - `pdf-parse` v2 (`lib/ocrPipeline.ts:239-243`, `services/ocrService.ts:264-269`) lacks `{ max: 50 }` page limit and timeout; Tesseract timeout does not terminate the underlying worker.
   - OCR still runs synchronously on `/ocr`, `/extract`, and `/text` rather than a durable background job queue; `JSZip` dossier export buffers all binaries in RAM.
   - `GET /api/evidence/[id]/text` and `POST /api/evidence/[id]/extract` read `.bin` directly without verifying disk SHA-256.
3. **Fake Fallback IPs in Non-Audit-Export Routes:** `"103.45.67.89"` and `"127.0.0.1"` fallbacks still exist in other `logAuditEvent` call sites (`upload`, `download`, `cases`, `officers`, `dossiers`, `evidenceLifecycle.ts:423`).
4. **Functional Gaps:**
   - `public/frontend/js/cross-dept.js` is not connected to `/api/access-grants`.
   - `scripts/bootstrap_admin.mjs` and `scripts/backup_evidence_db.mjs` / `restore_evidence_db.mjs` only support SQLite `dev.db`, not PostgreSQL.
   - `services/translationService.ts` returns `null` without clear UI notice; `POST /api/cases/[caseId]/dossier/export` (`format: "PDF"`) falls through to JSON and `lib/dossierExport.ts` returns `.txt` for `PDF`.
   - Note: During browser testing, navigating directly to `/frontend/pages/vault.html` returned `404` (the active page is `/frontend/pages/evidence.html`).
5. **Engineering & Reliability:**
   - Missing `@@index` on `Case` (`departmentId`, `status`, `createdAt`, `incidentType`) and `Evidence` (`caseId`, `sha256Hash`, `status`, `uploadedAt`) in `prisma/schema.postgresql.prisma`.
   - `123` Prisma `as any` casts, duplicate `lib/prismaPg.ts` singleton, and external hash anchoring / RFC 3161 TSA not yet integrated.
   - `.env.local` on this workstation still points to `postgres` for local presentation convenience; production/staging must configure `DATABASE_URL` with `rakshak_app_user` (`rolbypassrls = false`) and apply `20261213_phase7_rls_runtime_hardening.sql`.
