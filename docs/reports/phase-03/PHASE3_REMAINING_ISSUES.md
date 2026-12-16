# RAKSHAK v3.0 — Phase 3 Remaining Issues

**Date:** 2026-12-12  

1. **Next.js `16.4.3` Security Advisory (`P1`):** `next build` emits an upgrade recommendation for Next.js `16.4.3` (`next upgrade --agent=security`).
2. **SQLite Migration Drift (`P2`):** `prisma/migrations/` (SQLite) stops at Phase 35; SQLite is retained only for local sandbox convenience and is not a supported production target.
3. **Audio Transcription & Chat Translation Stub (`P2`):** `services/translationService.ts` returns `null` for live Whisper/IndicTrans processing; only pre-ingested transcripts/translations are served.
4. **No ESLint Configured (`P2`):** `eslint` is not installed in `package.json`.
5. **Legacy `prisma as any` Casts (`P3`):** `lib/prisma.ts` casts `PrismaClientPg` to `PrismaClientSqlite` and several routes use `prisma as any`.
6. **Not Production-Ready:** Live production deployment remains gated on external infrastructure (TLS, hardware WORM), Next.js security upgrade, and non-default secrets.
