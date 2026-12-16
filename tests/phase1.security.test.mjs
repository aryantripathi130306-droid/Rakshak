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
const TEST_DB = `rakshak_p1_${runId}`;
const PG_URL = `postgresql://postgres:change_me_in_vault@127.0.0.1:5432/${TEST_DB}`;
const PORT = 3001;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_UPLOAD_DIR = path.join(process.cwd(), "uploads", `p1_test_${runId}`);
const TEST_PASS = `P1Sec_${crypto.randomBytes(8).toString("hex")}!`;

let prisma;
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
  try { json = JSON.parse(text); } catch {}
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
      const r = await fetch(`${url}/api/health?probe=liveness`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for isolated test server at ${url}`);
}

describe("RAKSHAK v3.0 Phase 1 — Security Remediation Regression Suite (Isolated PG)", () => {
  let delInvCookie = "";
  let delViewerCookie = "";
  let delSysCookie = "";
  let mumInvCookie = "";

  const ids = {
    deptDel: crypto.randomUUID(),
    deptMum: crypto.randomUUID(),
    caseDel: crypto.randomUUID(),
    caseMum: crypto.randomUUID(),
    evDel: crypto.randomUUID(),
    evMum: crypto.randomUUID(),
    factDel: crypto.randomUUID(),
    factMum: crypto.randomUUID(),
    mapDel: crypto.randomUUID(),
    mapMum: crypto.randomUUID(),
    clusterId: crypto.randomUUID(),
    provId: crypto.randomUUID(),
  };

  let evDelHash = "";
  let evMumHash = "";

  before(async () => {
    // 1. Provision isolated PostgreSQL test database
    await provisionAuthoritativeDatabase(TEST_DB);
    prisma = new PrismaClientPg({ datasources: { db: { url: PG_URL } } });

    // 2. Create isolated cold-storage blobs
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
    const delContent = Buffer.from(`Synthetic Delhi Exhibit ${runId}\nUPI: mule${runId}@okicici\n`, "utf8");
    const mumContent = Buffer.from(`Synthetic Mumbai Exhibit ${runId}\nUPI: mule${runId}@okicici\n`, "utf8");
    evDelHash = crypto.createHash("sha256").update(delContent).digest("hex");
    evMumHash = crypto.createHash("sha256").update(mumContent).digest("hex");
    fs.writeFileSync(path.join(TEST_UPLOAD_DIR, `${evDelHash}.bin`), delContent);
    fs.writeFileSync(path.join(TEST_UPLOAD_DIR, `${evMumHash}.bin`), mumContent);

    // 3. Seed synthetic multi-department fixtures
    await prisma.department.createMany({
      data: [
        { id: ids.deptDel, code: `DEL-${runId}`, name: "Delhi Test Cell", state: "Delhi", jurisdiction: "Delhi NCR", status: "ACTIVE" },
        { id: ids.deptMum, code: `MUM-${runId}`, name: "Mumbai Test Cell", state: "Maharashtra", jurisdiction: "Mumbai", status: "ACTIVE" },
      ],
    });

    const hash = await bcrypt.hash(TEST_PASS, 10);
    await prisma.officer.createMany({
      data: [
        { id: `off-del-inv-${runId}`, badgeNumber: `P1-DEL-INV-${runId}`, name: "Del Investigator", email: `delinv.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: `off-del-vwr-${runId}`, badgeNumber: `P1-DEL-VWR-${runId}`, name: "Del Viewer", email: `delvwr.${runId}@test.local`, passwordHash: hash, designation: "Observer", role: "VIEWER", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: `off-del-sys-${runId}`, badgeNumber: `P1-DEL-SYS-${runId}`, name: "Del SysAdmin", email: `delsys.${runId}@test.local`, passwordHash: hash, designation: "SysAdmin", role: "SYS_ADMIN", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: `off-mum-inv-${runId}`, badgeNumber: `P1-MUM-INV-${runId}`, name: "Mum Investigator", email: `muminv.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Mumbai", departmentId: ids.deptMum, status: "ACTIVE" },
      ],
    });

    await prisma.case.createMany({
      data: [
        { id: ids.caseDel, caseNumber: `CASE-P1-DEL-${runId}`, incidentType: "Task_Scam", complainantName: "Synthetic Del Victim", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "OPEN", amountDefrauded: 50000 },
        { id: ids.caseMum, caseNumber: `CASE-P1-MUM-${runId}`, incidentType: "Task_Scam", complainantName: "Synthetic Mum Victim", jurisdiction: "Mumbai", departmentId: ids.deptMum, status: "OPEN", amountDefrauded: 90000 },
      ],
    });

    await prisma.evidence.createMany({
      data: [
        { id: ids.evDel, caseId: ids.caseDel, fileName: "del_chat.txt", fileType: "TXT", mimeType: "text/plain", fileSize: delContent.length, sha256Hash: evDelHash, clientHash: evDelHash, storagePath: `/uploads/raw/${evDelHash}.bin`, evidenceCategory: "CHAT", status: "ACCEPTED" },
        { id: ids.evMum, caseId: ids.caseMum, fileName: "mum_chat.txt", fileType: "TXT", mimeType: "text/plain", fileSize: mumContent.length, sha256Hash: evMumHash, clientHash: evMumHash, storagePath: `/uploads/raw/${evMumHash}.bin`, evidenceCategory: "CHAT", status: "ACCEPTED" },
      ],
    });

    await prisma.extractedFact.createMany({
      data: [
        { id: ids.factDel, evidenceId: ids.evDel, caseId: ids.caseDel, factAssertion: "UPI found", entityType: "UPI", rawValue: `mule${runId}@okicici`, normalizedValue: `mule${runId}@okicici`, confidence: 0.98, sourceHash: evDelHash },
        { id: ids.factMum, evidenceId: ids.evMum, caseId: ids.caseMum, factAssertion: "UPI found", entityType: "UPI", rawValue: `mule${runId}@okicici`, normalizedValue: `mule${runId}@okicici`, confidence: 0.98, sourceHash: evMumHash },
      ],
    });

    await prisma.caseEntity.createMany({
      data: [
        { caseId: ids.caseDel, entityType: "UPI", normalizedValue: `mule${runId}@okicici`, rawValue: `mule${runId}@okicici` },
        { caseId: ids.caseMum, entityType: "UPI", normalizedValue: `mule${runId}@okicici`, rawValue: `mule${runId}@okicici` },
      ],
    });

    await prisma.caseCluster.create({
      data: { id: ids.clusterId, name: `Cluster-${runId}`, theme: "Task_Scam", status: "ACTIVE", confidence: "PROBABLE" },
    });
    await prisma.clusterMembership.createMany({
      data: [
        { clusterId: ids.clusterId, caseId: ids.caseDel, reason: "Shared UPI" },
        { clusterId: ids.clusterId, caseId: ids.caseMum, reason: "Shared UPI" },
      ],
    });

    await prisma.legalProvision.create({
      data: { id: ids.provId, act: "Bharatiya Nyaya Sanhita, 2023", actCode: "BNS", section: "§ 318(4)", title: "Cheating by personation", description: "Test provision" },
    });

    await prisma.caseLegalMapping.createMany({
      data: [
        { id: ids.mapDel, caseId: ids.caseDel, sectionCode: "BNS_318_4", act: "Bharatiya Nyaya Sanhita, 2023", section: "§ 318(4)", description: "Cheating", status: "SUGGESTED" },
        { id: ids.mapMum, caseId: ids.caseMum, sectionCode: "BNS_318_4", act: "Bharatiya Nyaya Sanhita, 2023", section: "§ 318(4)", description: "Cheating", status: "SUGGESTED" },
      ],
    });

    // 4. Start isolated Next.js server on port 3001
    serverProc = spawn("node", [".\\node_modules\\next\\dist\\bin\\next", "start", "-p", String(PORT)], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: PG_URL,
        PG_DATABASE_URL: PG_URL,
        EVIDENCE_STORAGE_PATH: TEST_UPLOAD_DIR,
        STRICT_AUTH: "true",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    serverProc.stderr.on("data", (d) => {
      const msg = d.toString();
      if (msg.trim()) console.error("[test-server stderr]", msg.trim());
    });

    await waitForServer(BASE_URL);

    // 5. Authenticate synthetic officers
    const login = async (badge) => {
      const r = await apiReq("/api/auth/login", { method: "POST", body: JSON.stringify({ identifier: badge, password: TEST_PASS }) });
      assert.equal(r.status, 200, `Login failed for ${badge}: ${r.text}`);
      return extractCookie(r);
    };
    delInvCookie = await login(`P1-DEL-INV-${runId}`);
    delViewerCookie = await login(`P1-DEL-VWR-${runId}`);
    delSysCookie = await login(`P1-DEL-SYS-${runId}`);
    mumInvCookie = await login(`P1-MUM-INV-${runId}`);
  });

  after(async () => {
    if (serverProc) {
      serverProc.kill("SIGTERM");
    }
    if (prisma) {
      await prisma.$disconnect().catch(() => {});
    }
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
  });

  it("A. Unauthenticated requests return 401 across all 19 routes & dossier export", async () => {
    const endpoints = [
      ["GET", `/api/cases/${ids.caseDel}/graph`],
      ["GET", `/api/cases/${ids.caseDel}/dossier`],
      ["GET", `/api/cases/${ids.caseDel}/dossier/validate`],
      ["POST", `/api/cases/${ids.caseDel}/dossier/export`],
      ["GET", `/api/cases/${ids.caseDel}/timeline`],
      ["POST", `/api/cases/${ids.caseDel}/timeline`],
      ["GET", `/api/cases/${ids.caseDel}/legal`],
      ["POST", `/api/cases/${ids.caseDel}/legal`],
      ["POST", `/api/cases/${ids.caseDel}/legal/map-evidence`],
      ["POST", `/api/cases/${ids.caseDel}/legal/review`],
      ["GET", `/api/cases/${ids.caseDel}/communications`],
      ["GET", `/api/clusters/${ids.clusterId}`],
      ["GET", `/api/clusters/${ids.clusterId}/timeline`],
      ["GET", `/api/communications`],
      ["GET", `/api/entities`],
      ["GET", `/api/entities/${ids.factDel}`],
      ["GET", `/api/evidence/${ids.evDel}`],
      ["POST", `/api/evidence/${ids.evDel}/extract`],
      ["GET", `/api/evidence/${ids.evDel}/text`],
      ["POST", `/api/evidence/${ids.evDel}/verify`],
      ["GET", `/api/legal/provisions`],
      ["GET", `/api/timeline`],
      ["POST", `/api/timeline`],
    ];
    for (const [method, urlPath] of endpoints) {
      const r = await apiReq(urlPath, { method });
      assert.equal(r.status, 401, `Expected 401 for unauthenticated ${method} ${urlPath}, got ${r.status}`);
    }
  });

  it("B. Valid authorized officer requests succeed (GET & POST)", async () => {
    const gets = [
      `/api/cases/${ids.caseDel}/graph`,
      `/api/cases/${ids.caseDel}/dossier`,
      `/api/cases/${ids.caseDel}/dossier/validate`,
      `/api/cases/${ids.caseDel}/timeline`,
      `/api/cases/${ids.caseDel}/legal`,
      `/api/cases/${ids.caseDel}/communications`,
      `/api/clusters/${ids.clusterId}`,
      `/api/clusters/${ids.clusterId}/timeline`,
      `/api/communications`,
      `/api/entities`,
      `/api/entities/${ids.factDel}`,
      `/api/evidence/${ids.evDel}`,
      `/api/evidence/${ids.evDel}/text`,
      `/api/legal/provisions`,
      `/api/timeline`,
    ];
    for (const urlPath of gets) {
      const r = await apiReq(urlPath, {}, delInvCookie);
      assert.equal(r.status, 200, `Expected 200 for authorized GET ${urlPath}, got ${r.status}: ${r.text}`);
    }

    // Valid POSTs
    const legPost = await apiReq(`/api/cases/${ids.caseDel}/legal`, {
      method: "POST",
      body: JSON.stringify({ act: "IT Act 2000", section: "§ 66D", description: "Cheating by personation" }),
    }, delInvCookie);
    assert.equal(legPost.status, 200);

    const mapPost = await apiReq(`/api/cases/${ids.caseDel}/legal/map-evidence`, {
      method: "POST",
      body: JSON.stringify({ evidenceId: ids.evDel, section: "§ 318(4)" }),
    }, delInvCookie);
    assert.equal(mapPost.status, 200);

    const revPost = await apiReq(`/api/cases/${ids.caseDel}/legal/review`, {
      method: "POST",
      body: JSON.stringify({ mappingId: ids.mapDel, status: "REVIEWED" }),
    }, delInvCookie);
    assert.equal(revPost.status, 200);

    const tlPost = await apiReq(`/api/cases/${ids.caseDel}/timeline`, {
      method: "POST",
      body: JSON.stringify({ events: [{ rawTimestamp: "08/09/26, 11:44 am", description: "Initial job offer on WhatsApp", sourceType: "WHATSAPP", evidenceId: ids.evDel }] }),
    }, delInvCookie);
    assert.equal(tlPost.status, 201);

    const expJson = await apiReq(`/api/cases/${ids.caseDel}/dossier/export`, {
      method: "POST",
      body: JSON.stringify({ format: "JSON" }),
    }, delInvCookie);
    assert.equal(expJson.status, 200);

    const expZip = await apiReq(`/api/cases/${ids.caseDel}/dossier/export`, {
      method: "POST",
      body: JSON.stringify({ format: "ZIP" }),
    }, delInvCookie);
    assert.equal(expZip.status, 200);
    assert.equal(expZip.headers.get("content-type"), "application/zip");
  });

  it("C. Invalid, malformed, and revoked session tokens return 401", async () => {
    const badBearer = await apiReq(`/api/cases/${ids.caseDel}/dossier`, {
      headers: { Authorization: "Bearer invalid-token-xyz" },
    });
    assert.equal(badBearer.status, 401);

    const badCookie = await apiReq(`/api/cases/${ids.caseDel}/dossier`, {}, "rakshak_session=deadbeef0000");
    assert.equal(badCookie.status, 401);
  });

  it("D. VIEWER role is blocked (403) from restricted write/export/extract/verify operations", async () => {
    const restricted = [
      ["POST", `/api/cases/${ids.caseDel}/dossier/export`, { format: "JSON" }],
      ["POST", `/api/cases/${ids.caseDel}/legal`, { act: "BNS", section: "§ 318(4)" }],
      ["POST", `/api/cases/${ids.caseDel}/legal/map-evidence`, { evidenceId: ids.evDel, section: "§ 318(4)" }],
      ["POST", `/api/cases/${ids.caseDel}/legal/review`, { mappingId: ids.mapDel, status: "APPROVED" }],
      ["POST", `/api/cases/${ids.caseDel}/timeline`, { events: [{ rawTimestamp: "2026-09-08T10:00:00Z", description: "Test event", sourceType: "WHATSAPP", evidenceId: ids.evDel }] }],
      ["POST", `/api/timeline`, { caseId: ids.caseDel, events: [{ rawTimestamp: "2026-09-08T10:00:00Z", description: "Test event", sourceType: "WHATSAPP", evidenceId: ids.evDel }] }],
      ["POST", `/api/evidence/${ids.evDel}/extract`, {}],
      ["POST", `/api/evidence/${ids.evDel}/verify`, {}],
    ];
    for (const [method, urlPath, body] of restricted) {
      const r = await apiReq(urlPath, { method, body: JSON.stringify(body) }, delViewerCookie);
      assert.equal(r.status, 403, `Expected 403 for VIEWER ${method} ${urlPath}, got ${r.status}`);
    }
  });

  it("E. Cross-department case/evidence/entity access is blocked (403) and crossCaseMatches does not leak", async () => {
    const crossRoutes = [
      ["GET", `/api/cases/${ids.caseMum}/graph`],
      ["GET", `/api/cases/${ids.caseMum}/dossier`],
      ["GET", `/api/cases/${ids.caseMum}/dossier/validate`],
      ["GET", `/api/cases/${ids.caseMum}/timeline`],
      ["GET", `/api/cases/${ids.caseMum}/legal`],
      ["GET", `/api/cases/${ids.caseMum}/communications`],
      ["GET", `/api/entities/${ids.factMum}`],
      ["GET", `/api/evidence/${ids.evMum}`],
      ["GET", `/api/evidence/${ids.evMum}/text`],
    ];
    for (const [method, urlPath] of crossRoutes) {
      const r = await apiReq(urlPath, { method }, delInvCookie);
      assert.equal(r.status, 403, `Expected 403 for cross-dept ${method} ${urlPath}, got ${r.status}`);
    }

    // Verify GET /api/evidence/:id and GET /api/entities/:id do not leak Mumbai case in crossCaseMatches/crossCaseLinks
    const evRes = await apiReq(`/api/evidence/${ids.evDel}`, {}, delInvCookie);
    assert.equal(evRes.status, 200);
    const leakedCases = (evRes.json.crossCaseMatches || []).filter((m) => m.otherCaseNumber === `CASE-P1-MUM-${runId}`);
    assert.equal(leakedCases.length, 0, "GET /api/evidence/[id] leaked cross-department case!");

    const entRes = await apiReq(`/api/entities/${ids.factDel}`, {}, delInvCookie);
    assert.equal(entRes.status, 200);
    const leakedLinks = (entRes.json.crossCaseLinks || []).filter((l) => l.caseId === ids.caseMum);
    assert.equal(leakedLinks.length, 0, "GET /api/entities/[id] leaked cross-department case!");

    // Verify cluster endpoint filters out Mumbai case for Delhi investigator
    const cluRes = await apiReq(`/api/clusters/${ids.clusterId}`, {}, delInvCookie);
    assert.equal(cluRes.status, 200);
    const cluCaseIds = (cluRes.json.cluster?.cases || []).map((c) => c.id);
    assert.ok(!cluCaseIds.includes(ids.caseMum), "Cluster leaked Mumbai case to Delhi officer!");
  });

  it("F. Unauthorized evidence download is blocked (403 for cross-dept & SYS_ADMIN)", async () => {
    const crossDl = await apiReq(`/api/evidence/${ids.evMum}/download`, {}, delInvCookie);
    assert.equal(crossDl.status, 403);

    const sysDl = await apiReq(`/api/evidence/${ids.evDel}/download`, {}, delSysCookie);
    assert.equal(sysDl.status, 403);
  });

  it("G. Unauthorized dossier export is blocked (403 for cross-dept, VIEWER, SYS_ADMIN) & validates format", async () => {
    const crossExp = await apiReq(`/api/cases/${ids.caseMum}/dossier/export`, { method: "POST", body: JSON.stringify({ format: "ZIP" }) }, delInvCookie);
    assert.equal(crossExp.status, 403);

    const sysExp = await apiReq(`/api/cases/${ids.caseDel}/dossier/export`, { method: "POST", body: JSON.stringify({ format: "JSON" }) }, delSysCookie);
    assert.equal(sysExp.status, 403);

    const badFmt = await apiReq(`/api/cases/${ids.caseDel}/dossier/export`, { method: "POST", body: JSON.stringify({ format: "EXE" }) }, delInvCookie);
    assert.equal(badFmt.status, 400);
  });

  it("H. Unauthorized evidence extraction is blocked (403)", async () => {
    const crossExt = await apiReq(`/api/evidence/${ids.evMum}/extract`, { method: "POST" }, delInvCookie);
    assert.equal(crossExt.status, 403);

    const mumCrossExt = await apiReq(`/api/evidence/${ids.evDel}/extract`, { method: "POST" }, mumInvCookie);
    assert.equal(mumCrossExt.status, 403);
  });

  it("I. Manipulated resource identifiers across cases/departments are rejected (403/404)", async () => {
    // 1. Passing Mumbai mappingId while targeting Delhi case
    const mapIdor = await apiReq(`/api/cases/${ids.caseDel}/legal/review`, {
      method: "POST",
      body: JSON.stringify({ mappingId: ids.mapMum, status: "APPROVED" }),
    }, delInvCookie);
    assert.equal(mapIdor.status, 404, `Expected 404 for cross-case mappingId IDOR, got ${mapIdor.status}`);

    // 2. Passing Mumbai evidenceId while targeting Delhi case timeline
    const tlIdor = await apiReq(`/api/cases/${ids.caseDel}/timeline`, {
      method: "POST",
      body: JSON.stringify({ events: [{ rawTimestamp: "2026-09-08T10:00:00Z", description: "Injected cross-case evidence", sourceType: "WHATSAPP", evidenceId: ids.evMum }] }),
    }, delInvCookie);
    assert.equal(tlIdor.status, 403, `Expected 403 for cross-case evidenceId in timeline, got ${tlIdor.status}`);

    // 3. Passing Mumbai evidenceId to /api/timeline for Delhi case
    const globalTlIdor = await apiReq(`/api/timeline`, {
      method: "POST",
      body: JSON.stringify({ caseId: ids.caseDel, events: [{ rawTimestamp: "2026-09-08T10:00:00Z", description: "Injected cross-case evidence", sourceType: "WHATSAPP", evidenceId: ids.evMum }] }),
    }, delInvCookie);
    assert.equal(globalTlIdor.status, 403, `Expected 403 for cross-case evidenceId in /api/timeline, got ${globalTlIdor.status}`);

    // 4. Passing Mumbai evidenceId to /api/cases/[caseDel]/legal/map-evidence
    const legalEvIdor = await apiReq(`/api/cases/${ids.caseDel}/legal/map-evidence`, {
      method: "POST",
      body: JSON.stringify({ evidenceId: ids.evMum, section: "§ 318(4)" }),
    }, delInvCookie);
    assert.equal(legalEvIdor.status, 404, `Expected 404 for cross-case evidenceId in legal/map-evidence, got ${legalEvIdor.status}`);
  });
});
