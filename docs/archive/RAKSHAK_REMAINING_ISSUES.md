# RAKSHAK v3.0 — Remaining Issues & Recommendations

**Date:** 2026-12-12  

---

## 1. Remaining Security & Infrastructure Advisories

1. **Next.js `16.4.3` Security Advisory (`P1`):**
   - Running `next build` / `next dev` emits `SecurityFatalError` / warning: *"Your version of Next.js is affected by a known security vulnerability. We strongly recommend you upgrade Next.js."*
   - **Action:** Upgrade `next` via `next upgrade --agent=security` (with user approval).
2. **`.env.local` Uses Default Development DB Password (`P1` for Production):**
   - `.env.local` configures `DATABASE_URL` for `rakshak_demo` with a default development password (`change_me_in_vault`). `lib/env.ts` intentionally fails closed (`503` on `/api/health`) when `NODE_ENV=production` (`npm run start`) detects default credentials.
   - **Action:** Use `npm run dev` for local controlled demonstrations with `.env.local`, or replace the DB password in `.env.local` / `.env.production` before running `npm run start`.
3. **No ESLint Configured (`P2`):**
   - `eslint` is not installed in `node_modules` and no `lint` script exists in [package.json](file:///e:/Rakshak/package.json).

---

## 2. Architectural & Functional Debt (Non-Blocking for Controlled Demo)

1. **Dual Frontend Architecture (`P1`):**
   - The React SPA ([app/page.tsx](file:///e:/Rakshak/app/page.tsx), `components/`, [lib/mock-data.ts](file:///e:/Rakshak/lib/mock-data.ts)) remains in the codebase (shadowed by the `/` -> `/frontend/pages/login.html` redirect in [next.config.ts](file:///e:/Rakshak/next.config.ts)) and imports `@xyflow/react/dist/style.css`, which triggers the Turbopack PostCSS panic unless `--webpack` is used.
2. **Duplicate Backend Pipelines (`P2`):**
   - Two OCR/extraction pipelines exist ([services/ocrService.ts](file:///e:/Rakshak/services/ocrService.ts) + [services/extractionService.ts](file:///e:/Rakshak/services/extractionService.ts) with `mockBoundingBox()` vs [lib/ocrPipeline.ts](file:///e:/Rakshak/lib/ocrPipeline.ts) + [lib/factExtraction.ts](file:///e:/Rakshak/lib/factExtraction.ts)).
   - Two graph implementations exist ([services/graphService.ts](file:///e:/Rakshak/services/graphService.ts) vs [lib/graphIntelligence.ts](file:///e:/Rakshak/lib/graphIntelligence.ts)).
3. **Audio Transcription & Chat Translation Stub (`P2`):**
   - `getEvidenceTranscription()` and `getEvidenceChatTranslation()` in [services/translationService.ts](file:///e:/Rakshak/services/translationService.ts) return `null`; no live Whisper/IndicTrans worker is wired (only pre-seeded DB transcripts/translations are displayed).
4. **SQLite Migration Drift (`P2`):**
   - `prisma/migrations/` (SQLite) stops at Phase 35, whereas [prisma/schema.prisma](file:///e:/Rakshak/prisma/schema.prisma) includes Phase 36–39 models (applied via `db push` / scripts rather than Prisma migrate).
5. **Hardcoded Fallback Secret in `lib/entityResolution.ts` (`P2`):**
   - Line 511 falls back to a default digest secret if `RAKSHAK_ENTITY_DIGEST_SECRET` is unset.
6. **Dead UI Control (`P3`):**
   - "System Settings" (`SOON`, `disabled`) in [public/frontend/js/layout.js](file:///e:/Rakshak/public/frontend/js/layout.js) remains a placeholder.
