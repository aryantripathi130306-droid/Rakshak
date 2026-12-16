# RAKSHAK v3.0 — Phase 4 OCR Validation Report

> [!NOTE]
> OCR processing was executed against synthetic TXT, PDF, and PNG fixtures using the genuine on-premises pipeline (`lib/ocrPipeline.ts` and `services/ocrService.ts`).

## 1. Runtime Fix Applied During Phase 4

- **Observed Failure**: During initial `tests/phase4.e2e.test.mjs` execution against `next start`, `POST /api/evidence/p4-evi-02/ocr` (PDF) returned HTTP `500` with `"OCR processing failed: PDF parser engine failed to initialize"`.
- **Root Cause**: `createRequire(process.cwd() + "/package.json")` in `lib/ocrPipeline.ts` and `services/ocrService.ts` triggered a webpack static-analysis rewrite failure (`module.createRequire failed parsing argument`), causing `getPdfParser()` to return `null` inside compiled Next.js server chunks.
- **Fix**:
  - Added `serverExternalPackages: ["pdf-parse", "tesseract.js"]` in [next.config.ts](file:///e:/Rakshak/next.config.ts#L5).
  - Updated `getPdfParser()` in [lib/ocrPipeline.ts](file:///e:/Rakshak/lib/ocrPipeline.ts#L42-L64) and [services/ocrService.ts](file:///e:/Rakshak/services/ocrService.ts#L47-L69) to use `await import("pdf-parse")` and `pathToFileURL` worker preloading.

## 2. OCR Pipeline Verification Results

| Format | Fixture | Engine | Result | Observed Output |
|---|---|---|---|---|
| **Text (`text/plain`)** | `syn_whatsapp_chat.txt` (`p4-evi-01`) | `UTF8_TEXT_PARSER` | **PASS** | Automated `phase4.e2e.test.mjs` Test 3 extracted actual chat text and indicators |
| **PDF (`application/pdf`)** | `syn_bank_statement.pdf` (`p4-evi-02`) | `PDF_PARSE_V1` | **PASS** | Automated Test 3 + Browser UI `Run Forensic OCR`: `COMPLETED`, `230 chars • 98% conf`, extracted `Account Holder: Synthetic Complainant B`, `Beneficiary UPI: syn.mule@okicici`, `Reference Phone: +919811000901`, `Amount Transferred: INR 140,000`, and updated recognized entities (`UPI`, `PHONE`, `UTR`, `DOMAIN`) |
| **Image (`image/png`)** | `syn_screenshot.png` (`p4-evi-03`) | `TESSERACT_OCR_V5` | **PASS** | Automated Test 3 processed 1x1 PNG via Tesseract without crash |
| **Unsupported / Unreadable / Failure / Retry / Unauthorized** | Covered in `tests/phase2_2.ocr_pilot.test.mjs` | `lib/ocrPipeline.ts` | **PASS** | Regression suite verifies unsupported MIME rejection, hash mismatch protection, failure persistence, and RBAC/department access checks |
