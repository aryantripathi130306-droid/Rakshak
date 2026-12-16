# RAKSHAK v3.0 — Phase 6 File Upload, PDF & OCR Security Audit

## Verification Summary (Items 1–14)

| # | Control | Classification | Observed Implementation |
| --- | --- | --- | --- |
| 1 | Max upload size | **PARTIALLY IMPLEMENTED** | `MAX_UPLOAD_SIZE_BYTES` (100 MB default) checked on `file.size` (`app/api/evidence/upload/route.ts:37,109-114`), but `request.formData()` and `webReadableToBuffer` (`lib/crypto.ts:55-66`) buffer in RAM without a streaming byte-cap. |
| 2 | Content-based MIME validation | **CONFIRMED** | No magic-byte inspection (`file-type` or header signatures). `upload/route.ts:202` trusts `file.type`; OCR routing uses `mimeType` + extension only. |
| 3 | File extension validation | **ALREADY FIXED** | Whitelist `ALLOWED_EXTENSIONS` (`PNG`, `JPG`, `JPEG`, `PDF`, `TXT`, `EML`, `CSV`, `JSON`, `WAV`, `MP3`, `MP4`, `BIN`, `DOCX`, `XLSX`) enforced at `upload/route.ts:132-142`. |
| 4 | Malicious filename handling | **ALREADY FIXED** | Upload rejects `..`, `/`, `\`, `\0`, and control chars (`upload/route.ts:117-131`); downloads sanitize `Content-Disposition` (`download/route.ts:179-182`; `dossierExport.ts:29-36`). |
| 5 | Path traversal prevention | **PARTIALLY IMPLEMENTED** | `LocalFilesystemStorageAdapter.resolvePath()` validates `isValidSha256` + prefix check (`services/storageAdapter.ts:83-95`), but `extract/route.ts:30`, `text/route.ts:52`, `ocrService.ts:481`, and `ocrPipeline.ts:551` join `${sha256Hash}.bin` directly. |
| 6 | Archive extraction safety | **NOT APPLICABLE** | No archive extraction exists (`.zip`/`.tar`/`.gz` not in `ALLOWED_EXTENSIONS`). Note: `JSZip` export (`dossier/export/route.ts:221-256`) buffers all binaries in RAM at once. |
| 7 | PDF page limits | **CONFIRMED** | `pdf-parse` v2 (`new pdfParse.PDFParse({ data: buffer })` + `parser.getText()`) in `lib/ocrPipeline.ts:239-243` and `services/ocrService.ts:264-269` passes **no** page limit (`{ max: 50 }` only in v1 fallback). |
| 8 | OCR timeouts | **PARTIALLY IMPLEMENTED** | Image OCR has `OCR_TIMEOUT_MS = 45_000` via `Promise.race` (`ocrPipeline.ts:152-156`), but does not terminate the underlying Tesseract worker on timeout. PDF extraction has **no** timeout. |
| 9 | Memory limits | **PARTIALLY IMPLEMENTED** | `MAX_OCR_FILE_SIZE = 25 MB` enforced in OCR pipelines (`ocrPipeline.ts:20`, `ocrService.ts:113`), but upload (100 MB), storage retrieval, and `JSZip` export buffer full files in RAM. |
| 10 | Failure recovery | **PARTIALLY IMPLEMENTED** | `ocrPipeline.ts` records `FAILED` `ExtractedTextArtifact`, but never writes an initial `PROCESSING` row; `upload/route.ts:282-284` fire-and-forget `.catch()` only logs to `console.error`. |
| 11 | Duplicate processing prevention | **PARTIALLY IMPLEMENTED** | `executeSecureOcrJob` checks for `COMPLETED`/`PROCESSING` (`ocrPipeline.ts:520-545`) but has a TOCTOU race (never inserts `PROCESSING` first); `services/ocrService.ts` has no duplicate guard. |
| 12 | Temp-file cleanup | **PARTIALLY IMPLEMENTED** | `ocrPipeline.ts:653-680` writes/unlinks redundant temp files in `finally` (ignoring errors) with no startup sweep for crash orphans. |
| 13 | Unauthorized download protection | **ALREADY FIXED** | `GET /api/evidence/[id]/download` enforces `authenticateOfficer`, `canAccessEvidenceAsync("read:binary")`, `QUARANTINED`/`REJECTED`/`SEALED` blocks, and read-time SHA-256 verification. |
| 14 | Large-file & async OCR architecture | **CONFIRMED** | Upload triggers unmonitored fire-and-forget `Promise` (`maxDuration = 30`), while `/ocr`, `/extract`, and `/text` run OCR **synchronously** in HTTP handlers. |

## Recommendation on Async OCR
Move OCR execution out of synchronous HTTP handlers (`/ocr`, `/extract`, `/text`) and unmonitored fire-and-forget upload promises into a durable background job queue backed by `ExtractedTextArtifact` (`PENDING` → `PROCESSING` → `COMPLETED` / `FAILED`), consolidating `services/ocrService.ts` into `lib/ocrPipeline.ts`.
