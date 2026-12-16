# RAKSHAK v3.0 — Phase 6 Repository Baseline Report

## 1. Git & Working Tree State
- **Current Branch:** `chore/rakshak-phase5-dependency-upgrade`
- **HEAD Commit:** `a4e8a54bb66f3f3228798e05733fe64301fa21e3`
- **Baseline Checkpoint Branch:** `checkpoint/rakshak-phase5-baseline` (`0ac8597590f0f5f90960247317b5b8683eaf1799`)
- **Working Tree (`git status --short`):**
  - `M prisma/dev.db` (local SQLite DB, excluded from commits)
  - `?? .agents/skills/gravitas/`
  - `?? PHASE5_2_*.md` (5 Phase 5.2 closeout reports)
  - `?? skills-lock.json`
  - `?? uploads/synthetic_demo_presentation/5fc9e2521bb54a6ab5811716bc6fd6fad5f1f540dfa672d868d328182534e63a.bin`
- **No source files, schemas, or dependencies were modified during Phase 6.**

## 2. Package & Runtime Versions (`package.json`)
- **Name / Version:** `rakshak` / `0.1.0`
- **Next.js:** `16.5.1`
- **React / React DOM:** `19.2.8` / `19.2.8`
- **Prisma (`prisma` / `@prisma/client`):** `^5.22.0` / `^5.22.0`
- **Other Key Packages:** `jspdf` (`^4.2.1`, transitive `dompurify@3.5.1`), `pdf-parse` (`^2.4.5`), `tesseract.js` (`^7.0.0`), `jszip`, `zod` (`4.6.7`)

## 3. Prisma & Migration Configuration
- **SQLite Schema:** `prisma/schema.prisma` (outputs to `@prisma/client`)
- **PostgreSQL Schema:** `prisma/schema.postgresql.prisma` (outputs to `@prisma/client-pg`, 31 models)
- **PostgreSQL Migrations (`prisma/migrations_pg/`):** 11 SQL files (`20261011_rls_tenant_isolation.sql` through `20261025_phase39_ocr_fact_extraction.sql`), validated via `scripts/authoritative_migration_runner.mjs` (`MIG_INV_OK: 11`).
- **Active Environment Config:** `.env` points to `file:./dev.db`; `.env.local` points to `postgresql://postgres:***@127.0.0.1:5432/rakshak_demo` (credentials redacted).

## 4. API & Test Inventory
- **API Route Handler Files (`app/api/**/route.ts`):** `71` files
- **Exported HTTP Methods:** `97` methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`)
- **Test Files (`tests/`):** `9` files (`api.integration.test.mjs`, `phase1.security.test.mjs`, `phase2.e2e-helper.mjs`, `phase2_1.setup.mjs`, `phase2_2.ocr_pilot.test.mjs`, `phase3.backend.test.mjs`, `phase4.e2e.test.mjs`, `register-paths.mjs`, `unit.test.mjs`)
- **Root Documentation & Phase Reports:** 60+ `.md` files covering Phases 1–5.2, Phase 47 cleanup, ERD validation, and operational runbooks.
