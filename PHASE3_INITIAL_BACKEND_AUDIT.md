# RAKSHAK v3.0 — Phase 3 Initial Backend Audit

**Date:** 2026-12-12  
**Scope:** Pre-implementation baseline of backend configuration, database migrations, and remaining Phase 3 tasks.

---

## 1. Active Database & Migration Configuration

- **Active Local Environment (`.env.local`):** PostgreSQL 16 (`127.0.0.1:5432/rakshak_demo`), overriding `.env` (`file:./dev.db`).
- **Prisma Routing (`lib/prisma.ts`, `lib/prismaPg.ts`):** Dual-client singleton selecting `@prisma/client-pg` (`prisma/schema.postgresql.prisma`, 31 models) when `PG_DATABASE_URL` or `DATABASE_URL` begins with `postgres://`/`postgresql://`, and `@prisma/client` (`prisma/schema.prisma`, 31 models) for SQLite.
- **Authoritative PostgreSQL Migration System:** `prisma/migrations_pg/` (11 ordered SQL files covering RLS tenant isolation, access grants, case lifecycle, custody concurrency/integrity, cross-case intelligence, dossier reporting, and OCR fact extraction), executed with SHA-256 manifest verification and `ON_ERROR_STOP=1` by [scripts/authoritative_migration_runner.mjs](file:///e:/Rakshak/scripts/authoritative_migration_runner.mjs).
- **SQLite Legacy Drift:** `prisma/migrations/` stops at Phase 35 (`20261024180000_phase35_case_lifecycle`), whereas `prisma/schema.prisma` defines 31 models through Phase 39. SQLite is a local sandbox fallback only and is **not** a supported production deployment target.

---

## 2. Issues Already Resolved in Phases 1–2.2 (Not Repeated)

- **Timeline Parsing (`services/timelineService.ts`):** `DD/MM/YY` WhatsApp and `DD-Mon-YYYY` Bank SMS formats are parsed before `parseIsoTimestamp()`.
- **PDF Report Generation (`app/api/reports/generate/route.ts`, `download/route.ts`):** Real `jspdf` `%PDF-` binary output (`application/pdf`), actual `fileSizeBytes`, and `canAccessCaseAsync` check.
- **Audit Query & Validation (`app/api/audit/route.ts`):** Fixed `where.OR` overwrite via `where.AND`, added `400` invalid date checks, and `401` for unauthenticated requests.
- **Auth & Cookie Hardening (`services/authService.ts`, `app/api/auth/login/route.ts`, `public/frontend/js/api.js`, `login.js`):** Honored `SESSION_TTL_HOURS`, removed synthetic `"103.45.67.89"` fallback IPs, removed auto-admin bootstrap from login, removed hardcoded demo credentials, stopped storing `rakshak_token` in `localStorage`, and restricted `localhost` CSRF allowance to non-production.

---

## 3. Remaining Phase 3 Targets

1. **Audit Log Department Scoping (`app/api/audit/route.ts`):** Currently returns all audit logs to any role with `audit:view`/`audit:read` (`SUPERVISOR`, `DEPT_ADMIN`) without scoping by department for non-platform-wide roles (`SYS_ADMIN`, `AUDITOR`, `ADMIN`).
2. **Graph Service Consolidation (`services/graphService.ts` & `app/api/cases/[caseId]/graph/route.ts`):** `services/graphService.ts` still queries cross-case `CaseEntity` records without department/access-grant filtering, whereas `lib/graphIntelligence.ts` (`/api/graph`) enforces strict authorization and bounded traversal.
3. **Secret Configuration Hardening (`lib/entityResolution.ts`):** `computeKeyedDigest()` falls back to `"synthetic_rakshak_digest_key_default"` even when `NODE_ENV === "production"`.
4. **Legacy OCR/Extraction Mocks (`services/extractionService.ts`):** `mockBoundingBox()` fabricates bounding box coordinates when running regex extraction on raw text.
5. **Comprehensive Backend Test Suite (`tests/phase3.backend.test.mjs`):** Expand automated test coverage across migrations, constraints, timeline edge cases, PDF parsing (`pdf-parse`), audit filters/tenancy, graph scoping, session expiry, CSRF, and secret fail-closed behavior.
