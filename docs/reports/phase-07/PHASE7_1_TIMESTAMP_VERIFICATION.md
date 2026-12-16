# RAKSHAK v3.0 — Phase 7.1 Timestamp Semantics Verification

## 1. SQL Column & Function Inspection (`rakshak_p71_8387f8`)
- **`OfficerSession.expiresAt` SQL Type (`information_schema.columns`):** `timestamp without time zone`, `datetime_precision: 3` (stored in UTC by Prisma).
- **`set_authenticated_tenant_context` Expiry Clause (`pg_proc`):** `"expiresAt" > (NOW() AT TIME ZONE 'UTC')` (`TENANT_FN_USES_UTC_CAST: true`).

## 2. Multi-Timezone & Boundary Test Results
Tested a `+30 minutes` valid session and `-1 second` expired session across three PostgreSQL session timezones:

| Session Timezone (`SET LOCAL TIME ZONE`) | `+30m` Valid Session (`valid30mRows`) | `-1s` Expired Session (`expired1sRejected`) | Status |
| --- | --- | --- | --- |
| `UTC` | `1` (Dept A case returned) | `true` (rejected) | **PASS** |
| `Asia/Kolkata` (`+05:30`) | `1` (Dept A case returned) | `true` (rejected) | **PASS** |
| `America/New_York` (EST/EDT DST) | `1` (Dept A case returned) | `true` (rejected) | **PASS** |

Because `NOW() AT TIME ZONE 'UTC'` converts `TIMESTAMPTZ` to `TIMESTAMP WITHOUT TIME ZONE` in UTC, it matches Prisma's UTC `TIMESTAMP(3)` column semantics identically regardless of server/session timezone or DST transitions.
