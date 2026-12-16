# Rakshak (रक्षक) v3.0

> **Forensic Digital Evidence Intake & Cross-Case Syndicate Intelligence Platform**  
> **Status:** Controlled Staging / Verification Build (not yet cleared for public production deployment; see [Known Limitations](docs/security/RAKSHAK_KNOWN_LIMITATIONS.md) and [Phase 7 Remaining Issues](docs/reports/phase-07/PHASE7_REMAINING_ISSUES.md)).

Rakshak v3.0 is a cybercrime investigation, digital evidence custody, and cross-case intelligence platform built for cybercrime cells and forensic units. It provides dual SHA-256 evidence intake, offline OCR and deterministic entity extraction, canonical V2 chain-of-custody verification, cross-case graph analysis, and BSA 2023 §63 dossier generation.

---

## Core Modules

The active canonical frontend resides in `public/frontend/pages/` and `public/frontend/js/`, backed by Next.js App Router API routes under `app/api/`:

| Module | Page | Capabilities |
| :--- | :--- | :--- |
| **Dashboard** | [dashboard.html](public/frontend/pages/dashboard.html) | Officer session summary, scoped case/evidence/entity counters, activity trends, and recent records. |
| **Cases** | [cases.html](public/frontend/pages/cases.html) | Case registration, lifecycle state transitions, officer assignments, and supervisor approvals. |
| **Evidence Vault** | [evidence.html](public/frontend/pages/evidence.html) | Dual SHA-256 intake, integrity verification, OCR text extraction, fact review, and V2 custody logs. |
| **Intelligence Graph** | [graph.html](public/frontend/pages/graph.html) | Case-to-case cross-cluster intelligence graph (`lib/graphIntelligence.ts`) with masked identifiers and explainable links. |
| **Entities** | [entities.html](public/frontend/pages/entities.html) | Extracted identifiers (phone, UPI, bank/IFSC, domain/IP), candidate links, and analyst review history. |
| **Timeline** | [timeline.html](public/frontend/pages/timeline.html) | UTC-normalized chronological event reconstruction and Modus Operandi phase tagging. |
| **Reports & Legal** | [reports.html](public/frontend/pages/reports.html) | BSA §63 certificates, investigative dossiers, legal provision mapping, and JSON/ZIP/PDF exports. |
| **Cross-Department** | [cross-dept.html](public/frontend/pages/cross-dept.html) | Inter-department access grant workflow and department onboarding requests. |
| **Administration** | [admin.html](public/frontend/pages/admin.html) | Officer account management, RBAC role governance, pilot readiness, and feedback tracking. |
| **Audit Logs** | [audit.html](public/frontend/pages/audit.html) | Append-only audit log inspection and CSV/JSON exports with formula-injection sanitization. |
| **Authentication** | [login.html](public/frontend/pages/login.html) | Officer sign-in issuing `HttpOnly` `rakshak_session` cookies. |

---

## Technology Stack

- **Framework & Runtime:** Next.js `16.5.1`, React `19.2.8`, TypeScript, Node.js 20+
- **Database & ORM:** PostgreSQL 16 (primary multi-tenant runtime via `@prisma/client-pg`) and SQLite (`prisma/dev.db` via `@prisma/client` for local/unit-test fallback), Prisma `^5.22.0`
- **Forensic & Document Processing:** Node `crypto` (SHA-256), `pdf-parse` (`^2.4.5`), `tesseract.js` (`^7.0.0`), `jspdf` (`^4.2.1` + `dompurify@3.5.1`), `jszip`
- **Validation:** `zod` (`4.6.7`)

---

## Architecture Overview

- **API Gateway (`app/api/**`):** 71 route handler files (97 exported HTTP methods). Sensitive tenant-scoped handlers (72 handlers across 58 files) execute inside `withRlsSession()` (`lib/apiAuth.ts`).
- **PostgreSQL RLS Runtime (`lib/tenantContext.ts`, `lib/prisma.ts`):** `withTenantContext()` opens a dedicated Prisma interactive transaction, invokes PostgreSQL's 3-argument `set_authenticated_tenant_context(officerId, departmentId, sessionToken)`, binds the `TransactionClient` into `AsyncLocalStorage`, and routes all singleton `prisma` queries (with nested `SAVEPOINT` support) onto that exact connection.
- **Forensic Custody (`lib/custodyChain.ts`, `services/storageAdapter.ts`):** Content-addressed local storage (`<sha256>.bin`) and canonical V2 custody event hashing serialized with `pg_advisory_xact_lock`.
- **Cross-Case Intelligence (`lib/graphIntelligence.ts`, `lib/entityResolution.ts`, `lib/entityReview.ts`):** Scoped BFS and global case-to-case graph resolution with masked sensitive values and human-reviewed `EntityLink` provenance.

---

## Prerequisites & Local Installation

- **Prerequisites:** Node.js 20+ LTS, `npm`, PostgreSQL 16 (for RLS-enforced multi-tenant runtime).
- **Install dependencies:**

```bash
npm ci
```

---

## Environment Variables

Copy `.env.example` to `.env.local` (gitignored) and configure environment-specific values. Never commit real credentials or `.env.local`.

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | Runtime database connection. In PostgreSQL mode, use least-privilege `rakshak_app_user` (`rolsuper=false`, `rolbypassrls=false`). |
| `MIGRATION_DATABASE_URL` | Privileged migration connection (`rakshak_migrator` / admin), used only by `scripts/authoritative_migration_runner.mjs` (never by the Next.js runtime). |
| `STRICT_AUTH` | Set `true` to enforce cryptographic session authentication on all protected routes. |
| `SESSION_TTL_HOURS` | Server-side `OfficerSession` lifetime in hours (default `24`). |
| `EVIDENCE_STORAGE_PATH` | Directory for content-addressed `.bin` evidence exhibits (defaults to `uploads/raw` or isolated synthetic directory). |
| `RAKSHAK_ENTITY_DIGEST_SECRET` | Mandatory in `production` for keyed entity digests (`lib/entityResolution.ts`). |

---

## Database Setup & Authoritative Migrations

1. **Generate both Prisma clients (SQLite + PostgreSQL):**

```bash
npm run prisma:generate
```

2. **Provision an isolated PostgreSQL database and apply all 12 authoritative migrations (`prisma/migrations_pg/*.sql`):**

```bash
node scripts/authoritative_migration_runner.mjs <isolated_target_db_name>
```

Migration `12` (`prisma/migrations_pg/20261213_phase7_rls_runtime_hardening.sql`) enforces UTC-safe session expiry (`NOW() AT TIME ZONE 'UTC'`), drops the legacy 2-argument tenant context setter, and updates `Case`, `Evidence`, and `AuditLog` RLS policies.

3. **Optional synthetic demo dataset (isolated demo/test databases only):**

```bash
ALLOW_DEMO_SEED=true npm run seed:demo
```

---

## Development & Verification Commands

```bash
# Development & production server
npm run dev
npm run build
npm start

# Static & unit checks
npx tsc --noEmit
npm test
node scripts/check_frontend_imports.mjs
node scripts/check_frontend_integrity.mjs

# PostgreSQL security & E2E suites (each provisions & drops its own isolated DB)
node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs
node --import ./tests/register-paths.mjs --test tests/phase2_2.ocr_pilot.test.mjs
node --import ./tests/register-paths.mjs --test tests/phase3.backend.test.mjs
node --import ./tests/register-paths.mjs --test tests/phase4.e2e.test.mjs
node --import ./tests/register-paths.mjs --test tests/phase7.security.test.mjs
```

---

## Security & RBAC Overview

- **Authentication:** `POST /api/auth/login` verifies bcrypt password hashes and issues `HttpOnly; SameSite=Lax` `rakshak_session` cookies (`Secure` in production), backed by `OfficerSession` revocation and expiry checks.
- **Authorization:** `lib/accessControl.ts` enforces role permissions (`INVESTIGATOR`, `ANALYST`, `FORENSIC_EXAMINER`, `SUPERVISOR`, `DEPT_ADMIN`, `AUDITOR`, `ADMIN`, `SYS_ADMIN`), case assignments, and `AccessGrant` boundaries.
- **Database Isolation:** 20 of 31 PostgreSQL tables enforce `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` with 21 policies; runtime traffic connects as `rakshak_app_user` (`rolbypassrls = false`).

---

## Known Limitations

- `GET /api/cases/[caseId]/graph` still references legacy `services/graphService.ts` rather than `lib/graphIntelligence.ts`.
- Evidence upload does not yet inspect magic bytes; `pdf-parse` v2 calls lack page caps and OCR runs synchronously on `/ocr`, `/extract`, and `/text`.
- `services/translationService.ts` returns `null` (audio transcription/translation unavailable); `scripts/bootstrap_admin.mjs` and SQLite backup/restore scripts target `prisma/dev.db` rather than PostgreSQL.
- Local `LocalFilesystemStorageAdapter` does not provide hardware WORM; privileged DB superusers could still rewrite unanchored `CustodyEvent` rows.

---

## Documentation Index

- **Architecture:** [architecture.md](docs/architecture/architecture.md) · [drd.md](docs/architecture/drd.md) · [prd.md](docs/architecture/prd.md) · [technical_pillars.md](docs/architecture/technical_pillars.md) · [ERD Validation](docs/architecture/RAKSHAK_ERD_SCHEMA_VALIDATION_REPORT.md)
- **Setup & Operations:** [DEPLOYMENT.md](docs/setup/DEPLOYMENT.md) · [Admin Runbook](docs/setup/RAKSHAK_ADMIN_RUNBOOK.md) · [User Guide](docs/setup/RAKSHAK_USER_GUIDE.md) · [Pilot SOP](docs/setup/SOP_PILOT_OPERATIONS.md) · [Training Guides](docs/setup/TRAINING_GUIDES.md)
- **Security:** [System Rules](docs/security/rules.md) · [Known Limitations](docs/security/RAKSHAK_KNOWN_LIMITATIONS.md)
- **Verification Reports:** [Phase 6 Audits](docs/reports/phase-06/RAKSHAK_PHASE6_ROUTE_AUTHORIZATION_MATRIX.md) · [Phase 7 Remediation](docs/reports/phase-07/PHASE7_SECURITY_REMEDIATION_REPORT.md) · [Phase 7.1 Verification](docs/reports/phase-07/PHASE7_1_ROUTE_AUTHORIZATION_VERIFICATION.md) · [Phase 7.2 Cutover Acceptance](docs/reports/phase-07/PHASE7_2_FINAL_ACCEPTANCE_REPORT.md)
