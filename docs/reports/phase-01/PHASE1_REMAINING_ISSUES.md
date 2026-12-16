# RAKSHAK v3.0 — Phase 1 Remaining Issues

**Date:** 2026-12-12  

---

## 1. Remaining Security & Environment Items (Out of Phase 1 Scope or External)

1. **Next.js `16.4.3` Known Security Vulnerability (`P1`):**
   - `next build` and `next dev` emit an upgrade recommendation for Next.js `16.4.3`. Requires user decision on running `next upgrade --agent=security`.
2. **Legacy `services/graphService.ts` Cross-Case Query (`P1`):**
   - `GET /api/cases/[caseId]/graph` now enforces `requireCaseAccess` on the anchor case, but `resolveGraphIntelligence()` in [services/graphService.ts](file:///e:/Rakshak/services/graphService.ts) still queries `prisma.caseEntity` across other cases without `getDepartmentScopeFilter` (unlike [lib/graphIntelligence.ts](file:///e:/Rakshak/lib/graphIntelligence.ts) used by `/api/graph`). Phase 2 should retire `services/graphService.ts` in favor of `lib/graphIntelligence.ts`.
3. **Legacy `app/api/cases/[caseId]/dossier/route.ts` Cluster Memberships (`P2`):**
   - Enforces `requireCaseAccess` on the case, but includes `clusterMemberships.cluster.memberships.case` without filtering linked cluster cases by department.
4. **No ESLint Configured (`P2`):**
   - `eslint` is not installed in `node_modules` and no `lint` script exists in [package.json](file:///e:/Rakshak/package.json).
5. **`.env.local` Default Password (`P1` for Production `next start`):**
   - `.env.local` uses `change_me_in_vault` for `rakshak_demo`, which `lib/env.ts` intentionally rejects when `NODE_ENV=production` (`503` on `/api/health`).
6. **Note on Production Readiness:**
   - The system is **not** claimed production-ready; non-P0 functional debt (dual frontend, duplicate OCR/graph pipelines, audio/chat translation stub, SQLite migration drift) remains tracked for subsequent phases.
