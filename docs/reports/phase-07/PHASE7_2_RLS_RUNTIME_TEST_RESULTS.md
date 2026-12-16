# RAKSHAK v3.0 — Phase 7.2 RLS Runtime Test Results

All runtime RLS checks passed under **`rakshak_app_user`** (`rolsuper = false`, `rolbypassrls = false`):

| Check | Environment | Result | Evidence |
| --- | --- | --- | --- |
| Role privilege check | `rakshak_demo` & `rakshak_p7_831531` | **PASS** | `rolsuper: false, rolbypassrls: false` |
| Missing tenant context | `rakshak_p7_831531` (`appPrisma.case.findMany()`) | **PASS** | `0` rows returned |
| Cross-dept `SELECT` isolation | `tests/phase7.security.test.mjs` (#3–#9) | **PASS** | `0` Dept B records returned; direct cross-dept IDs return `403`/`404` |
| Cross-dept `UPDATE`/`DELETE`/`INSERT` | `tests/phase7.security.test.mjs` (#10) | **PASS** | `upd: 0, del: 0`; cross-dept `INSERT` blocked by RLS policy |
| UTC & DST timestamp expiry | `Asia/Kolkata`, `America/New_York`, `UTC` | **PASS** | `+1h` valid sessions succeed; `-1h` expired sessions rejected |
| Concurrent requests & pool reuse | `tests/phase7.security.test.mjs` (#10) | **PASS** | Parallel Dept A & Dept B HTTP requests strictly isolated |
| Live `.env.local` cutover smoke test | `next start --port 3030` on `rakshak_demo` (`rakshak_app_user`) | **PASS** | Login (`DL-CYBER-001`), Dashboard (`6` cases, `13` evidence), Cases, Graph (`7/16`, `5` links, `2` clusters) rendered with `0` console errors |
