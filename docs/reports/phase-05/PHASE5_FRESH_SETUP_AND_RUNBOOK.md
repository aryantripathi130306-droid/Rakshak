# RAKSHAK v3.0 — Phase 5 Fresh Setup & Operations Runbook

> [!IMPORTANT]
> This runbook reflects the **actually verified** PostgreSQL setup sequence tested in Phase 5 on an isolated PostgreSQL 16 database (`rakshak_p5_test`). It supersedes outdated SQLite instructions in `README.md`.

## 1. Prerequisites

- **Node.js**: v24.x (verified on `v24.15.0`)
- **PostgreSQL**: 16+ reachable at `127.0.0.1:5432`
- **External Dataset Note**: No external `./rakshak_demo_dataset/` CSV folder is required; synthetic fixtures are self-contained in [scripts/seed_demo.mjs](file:///e:/Rakshak/scripts/seed_demo.mjs).

## 2. Reproducible Setup Sequence (Verified)

### Step 1 — Install Dependencies
```bash
npm ci
```

### Step 2 — Configure Environment Variables
Copy `.env.example` to `.env.local` and set isolated PostgreSQL & secret values (never commit `.env.local`):
- `DATABASE_URL` / `PG_DATABASE_URL` / `DIRECT_URL` -> target PostgreSQL database URL (for synthetic demo seeding, database name must include `demo`, `test`, `p4`, `phase`, or `rakshak_e2e`)
- `SESSION_SECRET` -> 64-char random hex string
- `CUSTODY_HMAC_SECRET` -> 64-char random hex string
- `EVIDENCE_STORAGE_PATH` -> local evidence storage folder (e.g. `./uploads/p5_demo`)
- `STRICT_AUTH=true`

### Step 3 — Generate Prisma Clients (SQLite + PostgreSQL)
```bash
npm run prisma:generate
```

### Step 4 — Initialize Fresh Isolated Database & Apply Authoritative Migrations
```bash
node scripts/authoritative_migration_runner.mjs rakshak_p5_test
```
Verified output: applies all `11` SQL migrations with `ON_ERROR_STOP=1` and validates `31 tables, 20 RLS, 20 FORCE RLS, 21 policies`.

### Step 5 — Seed Synthetic Demo Data (Creates `SYN-DL-ADM`, `SYN-DL-INV`, `SYN-DL-VWR`, `SYN-MH-INV`)
> [!NOTE]
> `npm run db:bootstrap-admin` (`scripts/bootstrap_admin.mjs`) currently binds to `@prisma/client` (SQLite) and fails against `postgresql://` URLs. Use `npm run seed:demo` for isolated PostgreSQL demo provisioning.

```powershell
$env:ALLOW_DEMO_SEED="true"
$env:DEMO_OFFICER_PASSWORD="<choose-local-test-password>"
npm run seed:demo
```

### Step 6 — Start Development Server (Optional Verification)
```bash
npm run dev
# Verified: Ready in ~1.3s; /api/health returns 200 HEALTHY
```

### Step 7 — Generate Production Build
```bash
npm run build
# Note: Next.js 16.4.3 may exit 1 on first run with an upstream security upgrade notice; re-run once to complete build.
```

### Step 8 — Start Production Server
```bash
npm run start
# Open http://localhost:3000/ (redirects to /frontend/pages/login.html)
```

## 3. Verification Commands

```bash
node ./node_modules/typescript/bin/tsc --noEmit
node scripts/check_frontend_integrity.mjs
node scripts/check_frontend_imports.mjs
npm test
node --import ./tests/register-paths.mjs --test tests/phase1.security.test.mjs
node --import ./tests/register-paths.mjs --test tests/phase2_2.ocr_pilot.test.mjs
node --import ./tests/register-paths.mjs --test tests/phase3.backend.test.mjs
node --import ./tests/register-paths.mjs --test tests/phase4.e2e.test.mjs
```
