# RAKSHAK v3.0 — Phase 2.2 Remaining Issues

**Date:** 2026-12-12  

1. **Next.js `16.4.3` Security Advisory (`P1`):** `next build` emits an upgrade recommendation for Next.js `16.4.3` (`next upgrade --agent=security`).
2. **Hardcoded Default Case in `layout.js` Sidebar (`P3`):** On `pilot-readiness.html`, `layout.js` attempted a background fetch for a non-existent default case (`404` in console) when no active case was selected in `sessionStorage`.
3. **Mobile `375px` Topbar Clipping (`P2`):** Top header right-side user pill clips slightly at `375px` width (carried from Phase 2.1).
4. **No ESLint Configured (`P2`):** `eslint` is not installed in `package.json`.
5. **Valid Multi-Page Text PDF Browser Upload:** Corrupt PDF failure (`500` + `FAILED` artifact) and PNG Tesseract execution were verified via `tests/phase2_2.ocr_pilot.test.mjs`; digital PDF `pdf-parse` extraction in browser upload was not separately re-run.
6. **Not Production-Ready:** System is verified for controlled demonstration/pilot evaluation only; live production deployment remains gated on TLS, hardware WORM, and Next.js security upgrade.
