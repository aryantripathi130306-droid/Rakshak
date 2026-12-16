# RAKSHAK v3.0 — Phase 7.2 Database Configuration Audit

## 1. Environment & Connection Resolution Architecture (Task A)
- **Next.js & Prisma Runtime (`lib/prisma.ts`, `lib/prismaPg.ts`):** Both resolve `process.env.PG_DATABASE_URL || process.env.DATABASE_URL`. Neither reads `MIGRATION_DATABASE_URL`.
- **Application Routes & Services (`app/`, `lib/`, `services/`):** `0` references to `MIGRATION_DATABASE_URL` or `rakshak_migrator`.
- **Migration Runner (`scripts/authoritative_migration_runner.mjs`):** Updated to resolve `process.env.MIGRATION_DATABASE_URL` when set (falling back to local test defaults only for isolated test DB provisioning), keeping migration credentials completely separate from `DATABASE_URL`.
- **`.gitignore` Verification:** `.env*` is ignored (line 34), while `!.env.example` (line 35) is tracked.

## 2. Post-Cutover Local Configuration (Credentials Redacted)
- **`.env`:** `DATABASE_URL="file:./dev.db"` (SQLite fallback)
- **`.env.local` (gitignored, cut over in Phase 7.2):**
  - `DATABASE_URL="postgresql://rakshak_app_user:***@127.0.0.1:5432/rakshak_demo"`
  - `MIGRATION_DATABASE_URL="postgresql://postgres:***@127.0.0.1:5432/rakshak_demo"`
- **`.env.example` (tracked template):** Documents `DATABASE_URL` (`rakshak_app_user`) and `MIGRATION_DATABASE_URL` (`rakshak_migrator`).
