# RAKSHAK v3.0 — Phase 4 Graph & Timeline Report

> [!NOTE]
> All entities, cross-case links, and timeline events below are **synthetic test records** and do not represent real investigative intelligence or proof of criminal involvement.

## 1. Entity Resolution & Cross-Case Graph

- **Source of Truth**: `CaseEntity` and `EntityLink` tables populated in PostgreSQL (`7` case entities, `2` entity links across `3` synthetic cases and `2` departments).
- **Explainable Indicators Tested**:
  - **Intra-department link**: `SYN-DL-2026-001` <-> `SYN-DL-2026-002` via shared `UPI` `syn.mule@okicici` (`RULE_EXACT_NORM_IDENTIFIER`, `ANALYST_CONFIRMED`).
  - **Cross-department link**: `SYN-DL-2026-001` <-> `SYN-MH-2026-001` via shared `PHONE` `+919811000901`.
- **Non-Accusatory Framing**: Graph link explanations explicitly state: `"Potential association: both synthetic cases reference UPI syn.mule@okicici (requires investigator verification)."`
- **Automated Verification (`tests/phase4.e2e.test.mjs` Test 4)**:
  - Verified `/api/graph` and `/api/cases/[caseId]/graph` return DB-backed nodes/edges with explainable reasons and enforce department tenancy boundaries so unauthorized Mumbai case details do not leak to Delhi investigators.
- **Browser Verification (`graph.html`)**:
  - `SYN-DL-INV` observed `2 cases • 5 identifiers`, `1` Cross-Case Link (`CONFIRMED`), and department filter restricted to `SYN-DL-01 — Delhi Synthetic Cyber Cell` (Mumbai `SYN-MH-2026-001` not exposed).

## 2. Forensic Timeline

- **Timestamp Parsing & UTC Normalization (`services/timelineService.ts`)**:
  - WhatsApp source timestamp `"08/09/26, 11:44 am"` parsed explicitly under `DD/MM/YY` convention as `8 Sep 2026 11:44 AM` (`EVT-P4-TL-01`, `SYN-DL-2026-001`, linked to `syn_whatsapp_chat.txt` and `syn.mule@okicici`).
  - Secondary financial transfer event `"9 Sep 2026 04:30 PM"` (`Transferred ₹140,000 via UPI (synthetic)`).
  - Source timestamps preserved alongside normalized UTC `eventTime` values.
- **Automated & Browser Verification**:
  - `tests/phase4.e2e.test.mjs` Test 5 passed (`93.0555ms`), confirming UTC-normalized chronological ordering.
  - `timeline.html` in the browser rendered both events in ascending chronological order with case, entity, and exhibit linkages.
