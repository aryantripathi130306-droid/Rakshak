# RAKSHAK v3.0 — Phase 3 Backend Hardening Report

**Date:** 2026-12-12  
**Authoritative Database:** PostgreSQL 16 (`prisma/schema.postgresql.prisma`, `prisma/migrations_pg/`, `scripts/authoritative_migration_runner.mjs`)

---

## 1. Summary of Phase 3 Changes

1. **Database Migration Integrity (Task 1):**
   - Documented PostgreSQL (`prisma/migrations_pg/` + `scripts/authoritative_migration_runner.mjs`, 11 ordered SQL migrations + 20 RLS/FORCE RLS tables) as the authoritative deployment target in [PHASE3_INITIAL_BACKEND_AUDIT.md](file:///e:/Rakshak/PHASE3_INITIAL_BACKEND_AUDIT.md). SQLite (`prisma/migrations/`) is a legacy local sandbox only and not a production deployment target.
   - Verified repeatable isolated database provisioning (`rakshak_p3_796c93`) and database uniqueness/FK constraint enforcement.
2. **Forensic Timeline Accuracy (Task 2):**
   - Verified [services/timelineService.ts](file:///e:/Rakshak/services/timelineService.ts) parses `DD/MM/YY`, `DD-Mon-YYYY`, ISO-8601 TZ offsets, midnight boundaries, and DST-adjacent timestamps into canonical UTC without relying on ambiguous native `Date` parsing.
3. **Real PDF Report Generation (Task 3):**
   - Verified [app/api/reports/generate/route.ts](file:///e:/Rakshak/app/api/reports/generate/route.ts) and [app/api/reports/[id]/download/route.ts](file:///e:/Rakshak/app/api/reports/%5Bid%5D/download/route.ts) generate real `%PDF-` binaries (`application/pdf`, `.pdf` filename, actual `fileSizeBytes`) for both populated and empty cases, and verified the generated PDF bytes parse cleanly with `pdf-parse`.
4. **Audit API Correctness & Department Scoping (Task 4):**
   - Fixed **case-sensitive PostgreSQL `q` search** bug in [app/api/audit/route.ts](file:///e:/Rakshak/app/api/audit/route.ts) (removed `.toLowerCase()` on `q` so mixed-case queries match in PostgreSQL `contains`).
   - Added **department tenancy scoping** in [app/api/audit/route.ts](file:///e:/Rakshak/app/api/audit/route.ts) for non-platform-wide roles (`!["SYS_ADMIN", "AUDITOR", "ADMIN"].includes(role)`), preventing `DEPT_ADMIN`/`SUPERVISOR` from viewing audit logs of other departments.
5. **Graph Service Consolidation & Scoping (Task 5):**
   - Updated [services/graphService.ts](file:///e:/Rakshak/services/graphService.ts) (`resolveGraphIntelligence`) and [app/api/cases/[caseId]/graph/route.ts](file:///e:/Rakshak/app/api/cases/%5BcaseId%5D/graph/route.ts) to enforce `getDepartmentScopeFilter(officer)` on cross-case `CaseEntity` queries while preserving the existing response contract.
6. **Secret Configuration Hardening (Task 6):**
   - Updated `computeKeyedDigest()` in [lib/entityResolution.ts](file:///e:/Rakshak/lib/entityResolution.ts) to fail closed (`[SecurityError]`) when `NODE_ENV === "production"` and `RAKSHAK_ENTITY_DIGEST_SECRET` is unset.
7. **OCR / Extraction Mock Removal (Task 7):**
   - Removed `mockBoundingBox()` fabricated pixel coordinates from [services/extractionService.ts](file:///e:/Rakshak/services/extractionService.ts) (heuristic extraction now sets `boundingBox: null`; pixel coordinates are only populated from real Tesseract OCR).
