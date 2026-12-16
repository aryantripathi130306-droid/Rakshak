# RAKSHAK v3.0 — Phase 7.1 Custody Chain Verification

## 1. OCR `appendCustodyEventAsync` Integration (`lib/ocrPipeline.ts:712-734`)
Tested live via `POST /api/evidence/p71-ev-a1/ocr` (`forceReprocess: true`) on `rakshak_p71_8387f8` with an existing `INTAKE_UPLOAD` event (`sequenceNumber: 1`):
- **HTTP Status:** `200` — **PASS**
- **Custody Event Count:** `2` (`INTAKE_UPLOAD` + `OCR_EXTRACTION`, no duplicate/collision) — **PASS**
- **Sequence Numbers (`SEQS`):** `[1, 2]` (no hardcoded `sequenceNumber: 1`) — **PASS**
- **Previous Event Hash Linkage (`PREV_HASH_LINK_OK`):** `custEvents[1].prevEventHash === custEvents[0].eventHash` (`true`) — **PASS**
- **V2 Hash Chain Verification (`verifyCustodyChainEvents`):** `CHAIN_VALID: true` — **PASS**
- **Concurrency:** `appendCustodyEventAsync` uses `withEvidenceLock` + PostgreSQL `pg_advisory_xact_lock` + `SAVEPOINT`-safe `$transaction` — **PASS**

## 2. Privileged Database Rewrite Assessment
- **Status:** **PARTIAL PASS** (Tamper-evident at app layer, not tamper-proof against DB superuser).
- A PostgreSQL superuser (`postgres`) with direct SQL access can still rewrite `CustodyEvent` rows and recompute hashes from static `GENESIS_HASH` (`0000...`). Mitigating this requires external WORM checkpointing + RFC 3161 TSA (documented in `PHASE7_FORENSIC_INTEGRITY_REPORT.md`).
