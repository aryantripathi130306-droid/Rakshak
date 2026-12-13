# RAKSHAK v3.0 — Phase 2.1 Remaining Issues

**Date:** 2026-12-12  

1. **Next.js `16.4.3` Security Advisory (`P1`):** `next build` emits an upgrade recommendation for Next.js `16.4.3` (`next upgrade --agent=security`).
2. **Manual OCR Trigger Missing from Evidence Inspector UI (`P2`, Workflow C):** Extraction runs automatically on upload and via `POST /api/evidence/[id]/extract` or `/ocr`, but `evidence.html` has no manual "Trigger OCR / Re-extract" button.
3. **Pilot Readiness / Feedback UI Unavailable (`P2`, Workflow J):** `pilot-readiness.html` redirects to `admin.html`, which has no Pilot Feedback submission form (`/api/feedback` and `/api/pilot-readiness` exist in backend only).
4. **Mobile `375px` Topbar Clipping (`P2`):** On `dashboard.html` and `cases.html` at `375x812`, the top header user pill / avatar button clips slightly on the right edge.
5. **Minor Hardcoded UI Strings (`P3`):** `admin.html` officer filter tabs still show static counts (`All Officers (248)`); `audit.html` profile menu button did not open the sign-out dropdown.
6. **Untested Browser Sub-Actions:** Browser upload of a binary file through the `evidence.html` dropzone (covered at API level in `api.integration.test.mjs`) and live network disconnection simulation were not executed in the browser.
7. **No ESLint Configured (`P2`):** `eslint` is not installed in `package.json`.
8. **Not Production-Ready:** System is verified for controlled demonstration only; see above items and Next.js security upgrade advisory.
