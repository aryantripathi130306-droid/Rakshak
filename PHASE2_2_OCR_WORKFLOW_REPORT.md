# RAKSHAK v3.0 — Phase 2.2 OCR Workflow Report

**Date:** 2026-12-12  

---

## 1. Root Cause & Findings

1. Evidence upload (`POST /api/evidence/upload`) runs `executeOcrAndEntityExtraction` asynchronously in the background, while on-demand OCR status & processing are exposed via `GET` / `POST /api/evidence/[id]/ocr` (`lib/ocrPipeline.ts` + `lib/factExtraction.ts`).
2. **Security Gap Fixed:** `GET` and `POST /api/evidence/[id]/ocr` previously lacked `401` rejection for unauthenticated requests and `canAccessEvidenceAsync` tenancy checks. Both methods now enforce `requireEvidenceAccess(request, id, "read:metadata" | "verify")` in [app/api/evidence/[id]/ocr/route.ts](file:///e:/Rakshak/app/api/evidence/%5Bid%5D/ocr/route.ts).
3. **Storage Path Bug Fixed:** [lib/ocrPipeline.ts](file:///e:/Rakshak/lib/ocrPipeline.ts) hardcoded `uploads/raw` instead of honoring `process.env.EVIDENCE_STORAGE_PATH`. Updated to use `process.env.EVIDENCE_STORAGE_PATH || path.join(process.cwd(), "uploads", "raw")`.
4. **UI Integration Fixed:** Wired `getEvidenceOcr` and `triggerOcr` (with `forceReprocess`) from [public/frontend/js/api.js](file:///e:/Rakshak/public/frontend/js/api.js) into `renderAnalysisTab()` in [public/frontend/js/evidence.js](file:///e:/Rakshak/public/frontend/js/evidence.js), displaying real OCR status (`NOT_RUN`, `COMPLETED`, `FAILED`), engine, confidence, character count, extracted text preview, recognized entities, duplicate-request guard (`ocrInFlightForId`), and `Run Forensic OCR` / `Re-run OCR` / `Retry OCR` action.

---

## 2. Verification Results (Workflow C & API Suite)

- **API Suite (`tests/phase2_2.ocr_pilot.test.mjs`, isolated PG `rakshak_p2_2_a7a5ed`):** **PASS**
  - `401` unauthenticated & `403` (`VIEWER`, cross-department) enforced on `GET`/`POST /api/evidence/:id/ocr`.
  - Text exhibit (`chat.txt`) extracted `fraud@okicici`, phone, IFSC; repeated `POST` without `forceReprocess` returned existing artifact without duplicating facts.
  - PNG image processed via `TESSERACT_OCR_V5`.
  - Corrupt PDF returned HTTP `500` (`Forensic OCR execution failed`) and persisted `status: "FAILED"` without fabricating output.
  - Unsupported `.mp3` returned HTTP `400`.
- **Browser E2E (`Workflow C` on `http://localhost:3000`):** **PASS**
  - Opened `evidence.html`, clicked `Analysis`, triggered `Run Forensic OCR` and `Re-run OCR`, observed `Status: COMPLETED • Engine: TEXT_PARSER • 112 chars • 100% conf`, extracted text preview, and all 4 extracted entities (`UPI`, `PHONE`, `IFSC`, `UTR`) with zero console errors.
