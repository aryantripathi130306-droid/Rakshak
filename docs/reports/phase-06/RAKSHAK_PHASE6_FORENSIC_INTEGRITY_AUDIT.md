# RAKSHAK v3.0 — Phase 6 Forensic Integrity Audit

## Verification Matrix (Items A–L)

| Item | Requirement | Classification | Evidence Summary |
| --- | --- | --- | --- |
| A | SHA-256 from binary contents | **ALREADY FIXED** | `app/api/evidence/upload/route.ts:190-198` & `services/storageAdapter.ts:107-117` compute SHA-256 from `Buffer` and verify against `clientHash`. |
| B | Prevent silent file replacement | **PARTIALLY IMPLEMENTED** | Storage uses `<sha256>.bin` with `wx` exclusive flag (`storageAdapter.ts:124-129`), but `isHardwareWormCompliant: false` and `Evidence.sha256Hash` is not `@unique` in DB. |
| C | Canonical deterministic custody hashes | **ALREADY FIXED** | `lib/custodyChain.ts:87-213` uses `canonicalStringify` (sorted keys, UTC ISO dates) with V2 JSON envelope. |
| D | Concurrency-safe sequence numbers | **ALREADY FIXED** | `withEvidenceLock` + PG `pg_advisory_xact_lock` + `@@unique([evidenceId, sequenceNumber])` + 5-retry backoff (`lib/custodyChain.ts:218-384`). |
| E | Transactional event + DB updates | **PARTIALLY IMPLEMENTED** | `appendCustodyEventAsync` & `executeEvidenceTransition` use `$transaction`, but `upload/route.ts:205-264`, `evidenceOperations.ts`, and `download/route.ts:113-128` have non-transactional gaps. |
| F | Historical custody immutability | **ALREADY FIXED** | `PUT/PATCH/DELETE /api/evidence/[id]/custody` return `405`; PG revokes `UPDATE/DELETE/TRUNCATE` from `rakshak_app_user`; no app mutations exist. |
| G | Chain verification detects modifications | **ALREADY FIXED** | `verifyCustodyChainEvents` (`lib/custodyChain.ts:397-544`) recomputes V2/V1 hashes across all fields. |
| H | Chain verification detects deletions/reordering | **PARTIALLY IMPLEMENTED** | Detects middle/head deletions & reorderings via `sequenceNumber` + `prevEventHash`, but **tail truncation** (`[1..N-1]`) passes without external checkpoint, and `GET /api/evidence/[id]` orders by `timestamp` instead of `sequenceNumber`. |
| I | Identify missing/broken chain links | **ALREADY FIXED** | Returns `brokenAtIndex`, `expectedHash`, `actualHash`, `error`. |
| J | Metadata bound to binary | **PARTIALLY IMPLEMENTED** | `download` & `verify` check disk SHA-256; `GET /api/evidence/[id]/text:51-55` & `POST /api/evidence/[id]/extract:30-33` read `.bin` directly without verifying SHA-256. |
| K | Storage access respects dept permissions | **CONFIRMED** | `download` enforces `canAccessEvidenceAsync`; however `GET /api/evidence/[id]/custody` is unauthenticated, `GET /api/evidence/[id]/facts` bypasses auth when `auth===null`, and `GET /api/evidence?caseId=` drops jurisdiction filter. |
| L | Backup/restore preserves integrity | **PARTIALLY IMPLEMENTED** | `backup_evidence_db.mjs` & `restore_evidence_db.mjs` verify SHA-256 manifests for SQLite `dev.db` + `uploads/raw/`, but have **no PostgreSQL support** and do not run `verifyCustodyChainAsync`. |

---

## Privileged DB Access & External Anchoring Assessment
- **Privileged DB Rewrite Risk:** **VULNERABLE.** Because `GENESIS_HASH` is static (`0000...`, `lib/custodyChain.ts:18`) and `computeEventHash` uses unkeyed SHA-256, an actor with privileged DB access (`postgres` / `rakshak_admin_user`) can rewrite/delete/backdate `CustodyEvent` rows and recompute all hashes from genesis; `verifyCustodyChainEvents` will still return `valid: true`.
- **External Anchoring & Trusted Timestamps:** `createCustodyCheckpoint` / `verifyChainWithCheckpoint` (`lib/custodyChain.ts:565-765`) exist as unused library helpers (called only in Phase 36 test scripts). There is **no** RFC 3161 TSA, **no** external WORM/append-only anchoring, and **no** production checkpoint persistence.

## Key Findings
- **FOR-01 (High):** Non-transactional intake & quarantine mutations (`app/api/evidence/upload/route.ts:205-264`, `lib/evidenceOperations.ts:194-465`, `app/api/evidence/[id]/download/route.ts:113-128`) can leave `Evidence` status out of sync with `CustodyEvent`.
- **FOR-02 (Medium):** `GET /api/evidence/[id]/route.ts:48` orders `custodyEvents` by `timestamp` instead of `sequenceNumber`, risking false chain-break errors on same-millisecond events.
- **FOR-03 (Medium):** `GET /api/evidence/[id]/text` and `POST /api/evidence/[id]/extract` bypass `storageAdapter.retrieveEvidence(..., true)` and read `.bin` without SHA-256 verification.
- **FOR-04 (High):** Backup/restore scripts (`scripts/backup_evidence_db.mjs`, `scripts/restore_evidence_db.mjs`) only support SQLite `dev.db`, not PostgreSQL.
