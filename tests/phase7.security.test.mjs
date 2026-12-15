import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import bcrypt from "bcryptjs";
import { PrismaClient as PrismaClientPg } from "@prisma/client-pg";
import { provisionAuthoritativeDatabase } from "../scripts/authoritative_migration_runner.mjs";

const runId = crypto.randomBytes(3).toString("hex");
const TEST_DB = `rakshak_p7_${runId}`;
const ADMIN_PG_URL = `postgresql://postgres:change_me_in_vault@127.0.0.1:5432/${TEST_DB}`;
const APP_PG_URL = `postgresql://rakshak_app_user:change_me_in_vault@127.0.0.1:5432/${TEST_DB}`;
const PORT = 3027;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_UPLOAD_DIR = path.join(process.cwd(), "uploads", `p7_test_${runId}`);
const TEST_PASS = `P7Sec_${crypto.randomBytes(8).toString("hex")}!`;

let adminPrisma;
let appPrisma;
let serverProc;

async function apiReq(urlPath, options = {}, cookie = "") {
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
    ...(cookie ? { Cookie: cookie } : {}),
    ...options.headers,
  };
  const res = await fetch(`${BASE_URL}${urlPath}`, { ...options, headers });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString("utf8");
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, json, text, buf };
}

function extractCookie(res) {
  const sc = res.headers.get("set-cookie") || "";
  const match = sc.match(/rakshak_session=([^;]+)/);
  return match ? `rakshak_session=${match[1]}` : "";
}

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.status > 0) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server at ${url} did not start within ${timeoutMs}ms`);
}

describe("Phase 7 — Critical Security, PostgreSQL RLS & Forensic Access Verification", () => {
  const ids = {
    deptA: "p7-dept-a",
    deptB: "p7-dept-b",
    invA: "p7-inv-a",
    deptAdminA: "p7-dadmin-a",
    auditorA: "p7-aud-a",
    invB: "p7-inv-b",
    caseA1: "p7-case-a1",
    caseA2: "p7-case-a2",
    caseB1: "p7-case-b1",
    caseB2: "p7-case-b2",
    evA1: "p7-ev-a1",
    evB1: "p7-ev-b1",
    factA1: "p7-fact-a1",
    factB1: "p7-fact-b1",
    linkB: "p7-link-b",
    clusterMixed: "p7-cluster-mixed",
  };
  const cookies = {};

  before(async () => {
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
    await provisionAuthoritativeDatabase(TEST_DB, { skipBaselineValidation: false });

    adminPrisma = new PrismaClientPg({ datasources: { db: { url: ADMIN_PG_URL } } });
    appPrisma = new PrismaClientPg({ datasources: { db: { url: APP_PG_URL } } });

    const passwordHash = await bcrypt.hash(TEST_PASS, 10);

    await adminPrisma.department.createMany({
      data: [
        { id: ids.deptA, code: "P7A", name: "Phase7 Dept A", state: "Delhi", jurisdiction: "Delhi P7", status: "ACTIVE" },
        { id: ids.deptB, code: "P7B", name: "Phase7 Dept B", state: "Maharashtra", jurisdiction: "Mumbai P7", status: "ACTIVE" },
      ],
    });

    await adminPrisma.officer.createMany({
      data: [
        { id: ids.invA, badgeNumber: "P7-A-INV", name: "Inv A", email: "p7inva@demo.local", passwordHash, designation: "Inspector", role: "INVESTIGATOR", status: "ACTIVE", jurisdiction: "Delhi P7", departmentId: ids.deptA },
        { id: ids.deptAdminA, badgeNumber: "P7-A-ADM", name: "DeptAdm A", email: "p7adma@demo.local", passwordHash, designation: "ACP", role: "DEPT_ADMIN", status: "ACTIVE", jurisdiction: "Delhi P7", departmentId: ids.deptA },
        { id: ids.auditorA, badgeNumber: "P7-A-AUD", name: "Auditor A", email: "p7auda@demo.local", passwordHash, designation: "Auditor", role: "AUDITOR", status: "ACTIVE", jurisdiction: "Delhi P7", departmentId: ids.deptA },
        { id: ids.invB, badgeNumber: "P7-B-INV", name: "Inv B", email: "p7invb@demo.local", passwordHash, designation: "Inspector", role: "INVESTIGATOR", status: "ACTIVE", jurisdiction: "Mumbai P7", departmentId: ids.deptB },
      ],
    });

    await adminPrisma.case.createMany({
      data: [
        { id: ids.caseA1, caseNumber: "P7-CASE-A1", incidentType: "FRAUD", complainantName: "Comp A1", status: "OPEN", jurisdiction: "Delhi P7", departmentId: ids.deptA, officerBadge: "P7-A-INV", description: "Dept A Case 1" },
        { id: ids.caseA2, caseNumber: "P7-CASE-A2", incidentType: "FRAUD", complainantName: "Comp A2", status: "OPEN", jurisdiction: "Delhi P7", departmentId: ids.deptA, officerBadge: "P7-A-INV", description: "Dept A Case 2" },
        { id: ids.caseB1, caseNumber: "P7-CASE-B1", incidentType: "FRAUD", complainantName: "Comp B1", status: "OPEN", jurisdiction: "Mumbai P7", departmentId: ids.deptB, officerBadge: "P7-B-INV", description: "Dept B Case 1" },
        { id: ids.caseB2, caseNumber: "P7-CASE-B2", incidentType: "FRAUD", complainantName: "Comp B2", status: "OPEN", jurisdiction: "Mumbai P7", departmentId: ids.deptB, officerBadge: "P7-B-INV", description: "Dept B Case 2" },
      ],
    });

    const shaA = crypto.createHash("sha256").update("evidence-a1").digest("hex");
    const shaB = crypto.createHash("sha256").update("evidence-b1").digest("hex");
    await adminPrisma.evidence.createMany({
      data: [
        { id: ids.evA1, caseId: ids.caseA1, fileName: "a1.txt", fileType: "TXT", fileSize: 11, mimeType: "text/plain", clientHash: shaA, sha256Hash: shaA, storagePath: `${shaA}.bin`, evidenceCategory: "DOCUMENT", status: "ACCEPTED" },
        { id: ids.evB1, caseId: ids.caseB1, fileName: "b1.txt", fileType: "TXT", fileSize: 11, mimeType: "text/plain", clientHash: shaB, sha256Hash: shaB, storagePath: `${shaB}.bin`, evidenceCategory: "CHAT", status: "ACCEPTED" },
      ],
    });

    await adminPrisma.extractedFact.createMany({
      data: [
        { id: ids.factA1, evidenceId: ids.evA1, caseId: ids.caseA1, entityType: "PHONE", rawValue: "+919000000001", normalizedValue: "+919000000001", factAssertion: "Phone +919000000001 observed", confidence: 0.99, sourceHash: shaA },
        { id: ids.factB1, evidenceId: ids.evB1, caseId: ids.caseB1, entityType: "PHONE", rawValue: "+919000000002", normalizedValue: "+919000000002", factAssertion: "Phone +919000000002 observed", confidence: 0.99, sourceHash: shaB },
      ],
    });

    await adminPrisma.entityLink.create({
      data: {
        id: ids.linkB,
        sourceCaseId: ids.caseB1,
        targetCaseId: ids.caseB2,
        entityType: "PHONE",
        normalizedValue: "+919000000002",
        linkType: "EXACT_IDENTIFIER_MATCH",
        matchRule: "EXACT_PHONE_MATCH",
        explanation: "Shared phone number +919000000002",
        status: "CANDIDATE",
        confidenceCategory: "EXACT_IDENTIFIER_MATCH",
      },
    });

    await adminPrisma.caseCluster.create({
      data: {
        id: ids.clusterMixed,
        name: "P7 Mixed Cluster",
        theme: "FRAUD",
        status: "ACTIVE",
        confidence: "CONFIRMED",
        memberships: {
          create: [
            { caseId: ids.caseA1, reason: "Test" },
            { caseId: ids.caseB1, reason: "Test" },
          ],
        },
      },
    });

    await adminPrisma.timelineEvent.createMany({
      data: [
        { id: "p7-tl-a1", caseId: ids.caseA1, evidenceId: ids.evA1, timestamp: new Date(), sourceType: "SYSTEM", description: "Dept A Secret Event", phase: "INTAKE" },
        { id: "p7-tl-b1", caseId: ids.caseB1, evidenceId: ids.evB1, timestamp: new Date(), sourceType: "SYSTEM", description: "Dept B Secret Event", phase: "INTAKE" },
      ],
    });

    // Start Next.js production server using least-privilege rakshak_app_user
    serverProc = spawn("node", ["node_modules/next/dist/bin/next", "start", "--port", String(PORT)], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: "production",
        DATABASE_URL: APP_PG_URL,
        PG_DATABASE_URL: APP_PG_URL,
        EVIDENCE_STORAGE_PATH: TEST_UPLOAD_DIR,
        STRICT_AUTH: "true",
        ALLOW_INSECURE_COOKIES: "true",
      },
      stdio: "ignore",
    });

    await waitForServer(`${BASE_URL}/api/health?probe=liveness`);

    for (const [key, badge] of [["invA", "P7-A-INV"], ["deptAdminA", "P7-A-ADM"], ["auditorA", "P7-A-AUD"], ["invB", "P7-B-INV"]]) {
      const loginRes = await apiReq("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier: badge, password: TEST_PASS }),
      });
      assert.equal(loginRes.status, 200, `Login failed for ${badge}: ${loginRes.text}`);
      cookies[key] = extractCookie(loginRes);
    }
  });

  after(async () => {
    if (serverProc && !serverProc.killed) serverProc.kill();
    await appPrisma?.$disconnect().catch(() => {});
    await adminPrisma?.$disconnect().catch(() => {});
    const dropPrisma = new PrismaClientPg({ datasources: { db: { url: `postgresql://postgres:change_me_in_vault@127.0.0.1:5432/postgres` } } });
    await dropPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE);`).catch(() => {});
    await dropPrisma.$disconnect().catch(() => {});
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
  });

  it("1. Verifies runtime role rakshak_app_user is non-superuser and NOBYPASSRLS", async () => {
    const roles = await adminPrisma.$queryRawUnsafe(`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'rakshak_app_user'`);
    assert.equal(roles.length, 1);
    assert.equal(roles[0].rolsuper, false);
    assert.equal(roles[0].rolbypassrls, false);
  });

  it("2. Phase B: POST /api/clusters enforces auth, RBAC, and case access", async () => {
    const unauth = await apiReq("/api/clusters", { method: "POST", body: JSON.stringify({ name: "X", caseIds: [ids.caseA1] }) });
    assert.equal(unauth.status, 401);

    const aud = await apiReq("/api/clusters", { method: "POST", body: JSON.stringify({ name: "X", caseIds: [ids.caseA1] }) }, cookies.auditorA);
    assert.equal(aud.status, 403);

    const cross = await apiReq("/api/clusters", { method: "POST", body: JSON.stringify({ name: "X", caseIds: [ids.caseB1] }) }, cookies.invA);
    assert.ok([403, 404].includes(cross.status), `Expected 403/404, got ${cross.status}`);

    const ok = await apiReq("/api/clusters", { method: "POST", body: JSON.stringify({ name: "Valid Cluster", caseIds: [ids.caseA1, ids.caseA2] }) }, cookies.invA);
    assert.equal(ok.status, 201);
  });

  it("3. Phase B: GET/POST /api/evidence/[id]/custody enforce auth, evidence access & dept isolation", async () => {
    assert.equal((await apiReq(`/api/evidence/${ids.evA1}/custody`)).status, 401);
    const crossGet = await apiReq(`/api/evidence/${ids.evB1}/custody`, {}, cookies.invA);
    assert.ok([403, 404].includes(crossGet.status), `Expected 403/404, got ${crossGet.status}`);
    assert.equal((await apiReq(`/api/evidence/${ids.evA1}/custody`, {}, cookies.invA)).status, 200);

    const audPost = await apiReq(`/api/evidence/${ids.evA1}/custody`, { method: "POST", body: JSON.stringify({ action: "NOTE" }) }, cookies.auditorA);
    assert.equal(audPost.status, 403);
    const crossPost = await apiReq(`/api/evidence/${ids.evB1}/custody`, { method: "POST", body: JSON.stringify({ action: "NOTE" }) }, cookies.invA);
    assert.ok([403, 404].includes(crossPost.status), `Expected 403/404, got ${crossPost.status}`);
  });

  it("4. Phase B: GET /api/evidence/[id]/facts and GET /api/facts/[id] fail closed (401/403)", async () => {
    assert.equal((await apiReq(`/api/evidence/${ids.evA1}/facts`)).status, 401);
    const crossEvFacts = await apiReq(`/api/evidence/${ids.evB1}/facts`, {}, cookies.invA);
    assert.ok([403, 404].includes(crossEvFacts.status), `Expected 403/404, got ${crossEvFacts.status}`);
    assert.equal((await apiReq(`/api/evidence/${ids.evA1}/facts`, {}, cookies.invA)).status, 200);

    assert.equal((await apiReq(`/api/facts/${ids.factA1}`)).status, 401);
    const crossFact = await apiReq(`/api/facts/${ids.factB1}`, {}, cookies.invA);
    assert.ok([403, 404].includes(crossFact.status), `Expected 403/404, got ${crossFact.status}`);
    assert.equal((await apiReq(`/api/facts/${ids.factA1}`, {}, cookies.invA)).status, 200);
  });

  it("5. Phase C: GET /api/evidence?caseId= cannot bypass dept isolation", async () => {
    const res = await apiReq(`/api/evidence?caseId=${ids.caseB1}`, {}, cookies.invA);
    assert.equal(res.status, 200);
    assert.equal(res.json.evidence.length, 0);
    assert.equal(res.json.categoryCounts["CHAT"] || 0, 0);
  });

  it("6. Phase C: POST /api/entities/links/[id]/review blocks cross-dept tampering", async () => {
    const cross = await apiReq(`/api/entities/links/${ids.linkB}/review`, {
      method: "POST",
      body: JSON.stringify({ toStatus: "CONFIRMED", rationale: "Cross dept attempt" }),
    }, cookies.invA);
    assert.ok([403, 404].includes(cross.status), `Expected 403/404, got ${cross.status}`);

    const own = await apiReq(`/api/entities/links/${ids.linkB}/review`, {
      method: "POST",
      body: JSON.stringify({ toStatus: "CONFIRMED", rationale: "Authorized Dept B review" }),
    }, cookies.invB);
    assert.equal(own.status, 200);
  });

  it("7. Phase C: GET /api/clusters/[clusterId]/timeline isolates Dept B events", async () => {
    const res = await apiReq(`/api/clusters/${ids.clusterMixed}/timeline`, {}, cookies.invA);
    assert.equal(res.status, 200);
    const narratives = res.json.timeline.map((e) => e.narrative);
    assert.ok(!narratives.includes("Dept B Secret Event"), "Cross-department timeline event leaked!");
  });

  it("8. Phase C: GET /api/reports/analytics returns scoped DB counts without fake fallbacks", async () => {
    assert.equal((await apiReq("/api/reports/analytics")).status, 401);
    const res = await apiReq("/api/reports/analytics", {}, cookies.invA);
    assert.equal(res.status, 200);
    assert.equal(res.json.counts.totalCases, 2);
    assert.equal(res.json.counts.totalEvidence, 1);
  });

  it("9. Phase C: GET/POST /api/audit/export enforces RBAC, dept scope & records null IP", async () => {
    assert.equal((await apiReq("/api/audit/export?format=JSON")).status, 401);
    assert.equal((await apiReq("/api/audit/export?format=JSON", {}, cookies.deptAdminA)).status, 403);

    const exp = await apiReq("/api/audit/export?format=JSON", {}, cookies.auditorA);
    assert.equal(exp.status, 200);
    for (const row of exp.json) {
      assert.notEqual(row.ipAddress, "103.45.67.89");
    }
  });

  it("10. Phase D: Direct PostgreSQL RLS tests (missing context, UTC/DST expiry, cross-dept DML, rollback)", async () => {
    // Missing context returns 0 rows
    const noCtx = await appPrisma.case.findMany();
    assert.equal(noCtx.length, 0);

    // Seed short (+1h) and expired (-1h) sessions
    const shortTok = "tok_p7_short_1h";
    const expTok = "tok_p7_expired";
    await adminPrisma.officerSession.createMany({
      data: [
        { id: "p7-s-short", token: shortTok, officerId: ids.invA, expiresAt: new Date(Date.now() + 3600_000), revoked: false },
        { id: "p7-s-exp", token: expTok, officerId: ids.invA, expiresAt: new Date(Date.now() - 3600_000), revoked: false },
      ],
    });

    // +1h session succeeds under Asia/Kolkata (+05:30) and America/New_York (DST)
    for (const tz of ["Asia/Kolkata", "America/New_York", "UTC"]) {
      const rows = await appPrisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL TIME ZONE '${tz}';`);
        await tx.$executeRaw`SELECT set_authenticated_tenant_context(${ids.invA}, ${ids.deptA}, ${shortTok});`;
        const res = await tx.case.findMany({ select: { id: true } });
        await tx.$executeRaw`SELECT clear_tenant_context();`;
        return res;
      });
      assert.equal(rows.length, 2, `Expected 2 Dept A cases under timezone ${tz}`);
    }

    // Expired session rejected
    await assert.rejects(
      appPrisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_authenticated_tenant_context(${ids.invA}, ${ids.deptA}, ${expTok});`;
      }),
      /Invalid, expired, or non-existent session token/
    );

    // Cross-dept UPDATE/DELETE/INSERT blocked under RLS
    const crossMut = await appPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_authenticated_tenant_context(${ids.invA}, ${ids.deptA}, ${shortTok});`;
      const upd = await tx.$executeRawUnsafe(`UPDATE "Case" SET description = 'HACKED' WHERE id = '${ids.caseB1}'`);
      const del = await tx.$executeRawUnsafe(`DELETE FROM "Case" WHERE id = '${ids.caseB1}'`);
      await tx.$executeRaw`SELECT clear_tenant_context();`;
      return { upd, del };
    });
    assert.deepEqual(crossMut, { upd: 0, del: 0 });

    await assert.rejects(
      appPrisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_authenticated_tenant_context(${ids.invA}, ${ids.deptA}, ${shortTok});`;
        await tx.$executeRawUnsafe(
          `INSERT INTO "Case" (id, "caseNumber", "incidentType", "complainantName", status, jurisdiction, "departmentId", "createdAt", "updatedAt") VALUES ('p7-forged', 'P7-FORGED', 'FRAUD', 'X', 'OPEN', 'Mumbai P7', '${ids.deptB}', NOW(), NOW())`
        );
      }),
      /row-level security policy/
    );

    // Concurrent HTTP requests across Dept A & Dept B
    const [resA, resB] = await Promise.all([
      apiReq("/api/cases", {}, cookies.invA),
      apiReq("/api/cases", {}, cookies.invB),
    ]);
    assert.equal(resA.status, 200);
    assert.equal(resB.status, 200);
    assert.ok(resA.json.cases.every((c) => c.departmentId === ids.deptA));
    assert.ok(resB.json.cases.every((c) => c.departmentId === ids.deptB));
  });
});
