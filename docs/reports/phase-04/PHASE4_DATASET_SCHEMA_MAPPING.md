# RAKSHAK v3.0 — Phase 4 Dataset Schema Mapping

> [!NOTE]
> All records mapped below are **100% synthetic test fixtures** for controlled local/test verification. None represent real investigative intelligence.

## 1. Source Dataset Inspection Finding

- **Expected External Directory**: `./rakshak_demo_dataset/` (e.g. `cases.csv`, `entities.csv`, `evidence.csv`, `timeline_events.csv`, `custody_events.csv`)
- **Inspection Result**: **ABSENT FROM REPOSITORY** (`./rakshak_demo_dataset/` does not exist, and `0` `.csv` dataset files exist in `e:\Rakshak`).
- **Resolution**: Implemented `scripts/seed_demo.mjs` (`npm run seed:demo`) using deterministic synthetic records and real in-memory/on-disk fixtures (UTF-8 `.txt`, `jspdf`-generated `.pdf`, valid 1x1 `.png`) mapped directly to the authoritative PostgreSQL Prisma schema (`prisma/schema.postgresql.prisma`).

## 2. Schema Mapping Table

| Dataset Entity / Field | Existing Prisma Model | Target Database Field | Transformation | Validation Rule |
|---|---|---|---|---|
| Department `id` | `Department` | `id` | Deterministic ID (`p4-dept-del`, `p4-dept-mum`) | Non-empty string, primary key |
| Department `code` | `Department` | `code` | Uppercase synthetic code (`SYN-DL-01`, `SYN-MH-01`) | Unique key; upsert preserves existing |
| Department `name`, `state`, `jurisdiction`, `status` | `Department` | `name`, `state`, `jurisdiction`, `status` | Direct string mapping | `status` = `"ACTIVE"` |
| Officer `id`, `badgeNumber` | `Officer` | `id`, `badgeNumber` | Deterministic ID (`p4-off-*`) & badge (`SYN-DL-ADM`, `SYN-DL-INV`, `SYN-DL-VWR`, `SYN-MH-INV`) | Unique `badgeNumber`; upsert uses `update: {}` (never overwrites credentials) |
| Officer password | `Officer` | `passwordHash` | `bcrypt.hash(demoPass, 10)` | Never logged; sourced from `DEMO_OFFICER_PASSWORD` or random per-run |
| Officer `role`, `departmentId` | `Officer` | `role`, `departmentId` | Validated RBAC role (`ADMIN`, `INVESTIGATOR`, `VIEWER`) | Foreign key -> `Department.id` |
| Case `id`, `caseNumber` | `Case` | `id`, `caseNumber` | Deterministic ID (`p4-case-*`) & `SYN-DL-2026-001/002`, `SYN-MH-2026-001` | Unique `caseNumber`; `description` prefixed `SYNTHETIC_DEMO_DATASET:` |
| Case `incidentType`, `status`, `amountDefrauded` | `Case` | `incidentType`, `status`, `amountDefrauded` | Numeric float for `amountDefrauded` | `departmentId` FK -> `Department.id` |
| Evidence binary bytes | `LocalFilesystemStorageAdapter` | `storagePath` | Stored under `EVIDENCE_STORAGE_PATH` keyed by server SHA-256 | Real bytes only; no metadata-only or fake-size rows |
| Evidence `sha256Hash`, `fileSize` | `Evidence` | `sha256Hash`, `clientHash`, `fileSize` | Server-computed `crypto.createHash("sha256").update(buf).digest("hex")` & `buf.length` | Verified via `storage.retrieveEvidence(serverHash, true)` post-write |
| Evidence `metadata` | `Evidence` | `metadata` | JSON string `{ syntheticSource: "seed_demo_v4", disclaimer: "Synthetic test fixture" }` | Distinguishes synthetic test data |
| Custody Intake Event | `CustodyEvent` | `id`, `evidenceId`, `caseId`, `actorId`, `action`, `digest`, `sequenceNumber` | `INTAKE` event inside Prisma `$transaction` with Evidence creation | Chained SHA-256 digest; `sequenceNumber = 1`; FK -> `Evidence.id`, `Case.id` |
| Case Entities | `CaseEntity` | `id`, `caseId`, `entityType`, `normalizedValue`, `rawValue`, `maskedValue`, `sourceEvidenceId` | Normalized indicators (`PHONE`, `UPI`, `EMAIL`) | Unique deterministic ID (`p4-ent-*`); FK -> `Case.id` |
| Cross-Case Links | `EntityLink` | `id`, `sourceCaseId`, `targetCaseId`, `entityType`, `normalizedValue`, `matchRule`, `confidence`, `status`, `explanation` | Shared-indicator linkage (`SYN-DL-2026-001 <-> SYN-DL-2026-002` via `syn.mule@okicici`, and cross-dept `SYN-DL-2026-001 <-> SYN-MH-2026-001` via `+919811000901`) | Explanatory non-accusatory text (`"Potential association... requires investigator verification."`) |
| Timeline Events | `TimelineEvent` | `id`, `caseId`, `eventTime`, `sourceTimestamp`, `phase`, `title`, `sourceType`, `evidenceId` | `parseTimestamp()` (explicit DD/MM/YY WhatsApp & ISO UTC) + `classifyPhase()` | Chronological UTC `Date`; preserves `sourceTimestamp` |
