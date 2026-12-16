# RAKSHAK v3.0 — Phase 7 Forensic Integrity Report

## 1. V2 Custody Event Hashing Preservation & Repair
- **Canonical Format Preserved:** `lib/custodyChain.ts` V2 JSON envelope (`canonicalStringify` with lexicographically sorted keys and ISO-8601 UTC timestamps) and PostgreSQL `pg_advisory_xact_lock` + `@@unique([evidenceId, sequenceNumber])` remain intact.
- **Phase 7 Repair (`lib/ocrPipeline.ts:712-734`):** Replaced an obsolete `custodyEvent.create({ sequenceNumber: 1 }).catch(() => {})` call in `executeSecureOcrJob()` with `appendCustodyEventAsync(...)` so OCR extraction events join the canonical V2 chain without sequence collisions or PostgreSQL transaction aborts.

## 2. Threat Evaluation (Privileged DB vs Application Layer)

| Threat Scenario | Current Mitigation | Residual Risk |
| --- | --- | --- |
| Silent event modification (app layer) | `PUT`/`PATCH`/`DELETE /api/evidence/[id]/custody` return `405`; `rakshak_app_user` lacks `UPDATE`/`DELETE`; `verifyCustodyChainEvents` detects any field change. | None at app layer. |
| Event deletion / sequence manipulation | `@@unique([evidenceId, sequenceNumber])`, `CHECK` constraints, `prevEventHash` linkage, and `pg_advisory_xact_lock` prevent gaps/reordering; `verifyCustodyChainEvents` detects head/middle deletions. | Tail truncation (`[1..N-1]`) cannot be detected without an external head checkpoint. |
| Complete chain rewrite by privileged DB user | None internally: `GENESIS_HASH` is static (`0000...`) and `computeEventHash` uses unkeyed SHA-256. | A DB superuser (`postgres`) can rewrite and recompute an entire chain. |
| Independent verification records | `createCustodyCheckpoint` / `verifyChainWithCheckpoint` (`lib/custodyChain.ts:565-765`) exist as library helpers. | Not yet persisted externally or integrated into scheduled exports. |

## 3. Technical Design for External Hash Anchoring & Trusted Timestamps (Future Phase)
*Note: Per Phase 7 rules, no external anchoring service was introduced without authorization; this is a documented technical design only.*
1. **Periodic Root / Head Checkpointing:** Every N custody events (or hourly), compute an HMAC-SHA256 signed checkpoint (`createCustodyCheckpointFromDbAsync`) over `{ evidenceId, headSequenceNumber, headEventHash, timestampUtc }` using a dedicated HSM/KMS-backed key (`CUSTODY_CHECKPOINT_SECRET`) and ship it to an append-only WORM bucket (e.g., S3 Object Lock Compliance Mode) or independent off-host syslog/ledger.
2. **RFC 3161 Trusted Timestamping (TSA):** Submit the daily Merkle root of all `CustodyEvent.eventHash` values to an accredited RFC 3161 TSA and store the `.tsr` token alongside the WORM checkpoint, preventing backdating even by a compromised DB administrator.
3. **Storage Immutability:** Migrate `LocalFilesystemStorageAdapter` (`isHardwareWormCompliant: false`) to WORM object storage so `.bin` exhibits are independently tamper-proof at the storage layer, not merely tamper-evident via SHA-256.
