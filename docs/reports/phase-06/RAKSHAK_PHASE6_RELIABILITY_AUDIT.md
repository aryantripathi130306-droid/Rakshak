# RAKSHAK v3.0 — Phase 6 Reliability & Engineering Audit

## 1. Prisma Typing, Duplicate Clients & Connection Pooling
- **Prisma `as any` casts:** `123` occurrences across `app/` (`71`), `lib/` (`31`), and `services/` (`21`), masking type safety between `@prisma/client` and `@prisma/client-pg`.
- **Duplicate Database Clients:** `lib/prisma.ts` (`globalForPrisma.prisma`) and `lib/prismaPg.ts` (`globalForPrismaPg`) define two separate singleton `PrismaClientPg` instances if both are imported. Active scripts (`scripts/bootstrap_admin.mjs:17`, `scripts/restore_evidence_db.mjs:104`) also instantiate SQLite `PrismaClient` directly.
- **Connection Pool Configuration:** Neither `lib/prisma.ts`, `lib/prismaPg.ts`, nor `.env.example` configures `connection_limit`, `pool_timeout`, or a `pg.Pool` adapter.

## 2. Missing Database Indexes (`prisma/schema.postgresql.prisma`)
- `Case` (`lines 18-47`): Only `@unique` on `caseNumber`; lacks `@@index` on `departmentId`, `status`, `createdAt`, and `incidentType`.
- `Evidence` (`lines 49-79`): Zero `@@index` declarations; lacks indexes on `caseId`, `sha256Hash`, `status`, and `uploadedAt`.

## 3. Large Workloads & Concurrency
- **Synchronous / In-Memory Bottlenecks:** `POST /api/evidence/upload` buffers up to 100 MB in RAM; `POST /api/cases/[caseId]/dossier/export` buffers all case evidence binaries in RAM via `JSZip`; OCR runs synchronously in `/ocr`, `/extract`, and `/text` without `pdf-parse` v2 page limits or Tesseract worker termination on timeout.
- **No horizontal scaling claims made:** Current architecture is single-node in-memory locking (`evidenceLockQueues` in `lib/custodyChain.ts`, backed by PG advisory locks for custody sequences).

## 4. CI/CD, Browser Testing, Backup/Restore & Observability
- **CI (`.github/workflows/ci-release-validation.yml`):** Runs `npm ci`, dual `prisma generate`, migration payload checks, `tsc --noEmit`, `npm audit --audit-level=high`, frontend import/integrity checks, and `npm run build` on Node 24. **Gap:** Does not run `npm test` (`tests/unit.test.mjs`) or PostgreSQL E2E suites (`tests/phase4.e2e.test.mjs`) in CI.
- **Automated Browser Tests:** None (no Playwright/Puppeteer/Cypress suite).
- **Backup / Restore:** `scripts/backup_evidence_db.mjs` and `scripts/restore_evidence_db.mjs` are SQLite-only (`prisma/dev.db`); no PostgreSQL `pg_dump` / `pg_restore` automation exists.
- **Logging & Error Reporting:** Uses `console.error` / `console.warn` plus DB `AuditLog`; no structured logger (`pino`/`winston`) or external error reporting.
- **Dependencies:** `@types/node` is `^20` while CI runs Node `24`; no `eslint` or `prettier` script configured.
