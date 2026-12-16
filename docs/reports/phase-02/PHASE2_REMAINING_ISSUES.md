# RAKSHAK v3.0 — Phase 2 Remaining Issues

**Date:** 2026-12-12  

---

## 1. Remaining Non-Blocking Debt & External Advisories

1. **Next.js `16.4.3` Security Advisory (`P1`):**
   - `next build` and `next start` emit an upgrade advisory for Next.js `16.4.3` (`next upgrade --agent=security`).
2. **Retired `components/` & `lib/mock-data.ts` Still on Disk (`P2`):**
   - Retained on disk (not deleted) per Phase 2 non-destructive inspection rules, though no longer imported by `app/page.tsx`. Can be archived/removed in a dedicated cleanup phase.
3. **Consolidated Redirect Pages (`P3`):**
   - `legal.html`, `comms.html`, `pilot-readiness.html`, `case-detail.html`, and `evidence-viewer.html` act as client-side redirects to `reports.html`, `evidence.html`, `admin.html`, and `cases.html`. Standalone dedicated views for `legal.html` or `comms.html` do not exist.
4. **Unused `public/frontend/js/vault.js` (`P3`):**
   - Legacy JS file not loaded by any HTML page.
5. **Other Non-Phase-2 Items:**
   - No ESLint configured in `package.json`; `.env.local` uses default PG password `change_me_in_vault` for `rakshak_demo` (causes `/api/health` to return `503` in `NODE_ENV=production`); `services/translationService.ts` returns `null` for live Whisper/IndicTrans transcription.
   - System is **not** claimed production-ready.
