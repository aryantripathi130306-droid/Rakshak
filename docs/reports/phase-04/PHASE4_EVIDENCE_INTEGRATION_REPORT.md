# RAKSHAK v3.0 — Phase 4 Evidence Integration Report

> [!NOTE]
> All evidence exhibits evaluated in this phase are **synthetic test fixtures** stored in isolated test directories and isolated PostgreSQL databases.

## 1. Evidence Fixtures Integrated

| Exhibit ID | Case Number | File Name | MIME Type | Actual Byte Size | Storage & Hashing | Custody Chain |
|---|---|---|---|---|---|---|
| `p4-evi-01` | `SYN-DL-2026-001` | `syn_whatsapp_chat.txt` | `text/plain` | `159 B` | Stored via `LocalFilesystemStorageAdapter`; server SHA-256 computed & verified | `INTAKE` (`sequenceNumber: 1`) |
| `p4-evi-02` | `SYN-DL-2026-002` | `syn_bank_statement.pdf` | `application/pdf` | `~4 KB` | Stored via `LocalFilesystemStorageAdapter`; server SHA-256 computed & verified | `INTAKE` (`sequenceNumber: 1`) |
| `p4-evi-03` | `SYN-DL-2026-001` | `syn_screenshot.png` | `image/png` | `68 B` | Stored via `LocalFilesystemStorageAdapter`; SHA-256 `431ced6916a2a21a156e38701afe55bbd7f88969fbbfc56d7fe099d47f265460` | `INTAKE` (`sequenceNumber: 1`) |
| `p4-evi-04` | `SYN-MH-2026-001` | `syn_mumbai_log.txt` | `text/plain` | `85 B` | Stored via `LocalFilesystemStorageAdapter`; server SHA-256 computed & verified | `INTAKE` (`sequenceNumber: 1`) |

No metadata-only, fake-size, or fabricated-hash records were inserted.

## 2. Verification Results

- **Automated E2E (`tests/phase4.e2e.test.mjs` Test 2)**:
  - `POST /api/evidence/[id]/verify` recomputed SHA-256 from stored bytes on disk and confirmed `hashMatch: true` and `fileExists: true`.
  - Cross-department investigator (`SYN-DL-INV`) attempting to access Mumbai exhibit `p4-evi-04` was blocked (`403` / `404` department isolation enforced).
- **Browser UI Verification (`evidence.html`)**:
  - `SYN-DL-INV` saw `Showing 1 to 3 of 3 evidence files` (Delhi exhibits only).
  - Triggering `Verify Integrity (SHA-256)` on `p4-evi-03` (`syn_screenshot.png`) returned HTTP `200` with `verified: true`, `status: "VERIFIED"`, `hashMatch: true`, `fileExists: true`, `fileSizeBytes: 68`, `algorithm: "SHA-256"`.
