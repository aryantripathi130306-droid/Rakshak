import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import bcrypt from "bcryptjs";
import { PrismaClient as PrismaClientPg } from "@prisma/client-pg";
import { provisionAuthoritativeDatabase } from "../scripts/authoritative_migration_runner.mjs";
import { parseTimestamp, normalizeTimeline } from "../services/timelineService.ts";
import { computeKeyedDigest } from "../lib/entityResolution.ts";
import { validateEnvironment, resetConfigCache } from "../lib/env.ts";
import { extractEntities } from "../services/extractionService.ts";

const nodeRequire = createRequire(process.cwd() + "/package.json");
const { PDFParse } = nodeRequire("pdf-parse");

const runId = crypto.randomBytes(3).toString("hex");
const TEST_DB = `rakshak_p3_${runId}`;
const PG_URL = `postgresql://postgres:change_me_in_vault@127.0.0.1:5432/${TEST_DB}`;
const PORT = 3003;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_UPLOAD_DIR = path.join(process.cwd(), "uploads", `p3_${runId}`);
const TEST_PASS = `P3_${crypto.randomBytes(8).toString("hex")}!`;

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
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

describe("RAKSHAK v3.0 Phase 3 — Backend Reliability, DB Integrity & Forensic Accuracy", () => {
  let admCookie = "";
  let delSupCookie = "";
  let delInvCookie = "";
  let delVwrCookie = "";
  let mumInvCookie = "";

  const ids = {
    deptDel: crypto.randomUUID(),
    deptMum: crypto.randomUUID(),
    caseDel: crypto.randomUUID(),
    caseEmpty: crypto.randomUUID(),
    caseMum: crypto.randomUUID(),
    evDel: crypto.randomUUID(),
    offDelSup: crypto.randomUUID(),
    offMumInv: crypto.randomUUID(),
  };

  before(async () => {
    await provisionAuthoritativeDatabase(TEST_DB);
    prisma = new PrismaClientPg({ datasources: { db: { url: PG_URL } } });
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });

    await prisma.department.createMany({
      data: [
        { id: ids.deptDel, code: `DL-P3-${runId}`, name: "Delhi Cell", state: "Delhi", jurisdiction: "Delhi NCR", status: "ACTIVE" },
        { id: ids.deptMum, code: `MH-P3-${runId}`, name: "Mumbai Cell", state: "Maharashtra", jurisdiction: "Mumbai", status: "ACTIVE" },
      ],
    });

    const hash = await bcrypt.hash(TEST_PASS, 10);
    await prisma.officer.createMany({
      data: [
        { id: crypto.randomUUID(), badgeNumber: `P3-ADM-${runId}`, name: "P3 Admin", email: `adm.${runId}@test.local`, passwordHash: hash, designation: "ACP", role: "ADMIN", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: ids.offDelSup, badgeNumber: `P3-SUP-${runId}`, name: "P3 Del Supervisor", email: `sup.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "SUPERVISOR", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: crypto.randomUUID(), badgeNumber: `P3-INV-${runId}`, name: "P3 Del Investigator", email: `inv.${runId}@test.local`, passwordHash: hash, designation: "SI", role: "INVESTIGATOR", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: crypto.randomUUID(), badgeNumber: `P3-VWR-${runId}`, name: "P3 Del Viewer", email: `vwr.${runId}@test.local`, passwordHash: hash, designation: "Constable", role: "VIEWER", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: ids.offMumInv, badgeNumber: `P3-MUM-${runId}`, name: "P3 Mum Investigator", email: `mum.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Mumbai", departmentId: ids.deptMum, status: "ACTIVE" },
      ],
    });

    await prisma.case.createMany({
      data: [
        { id: ids.caseDel, caseNumber: `CASE-P3-DL-${runId}`, incidentType: "Task_Scam", complainantName: "Delhi Victim", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "OPEN", amountDefrauded: 50000 },
        { id: ids.caseEmpty, caseNumber: `CASE-P3-EMPTY-${runId}`, incidentType: "KYC_Freeze", complainantName: "Empty Case Victim", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "OPEN" },
        { id: ids.caseMum, caseNumber: `CASE-P3-MH-${runId}`, incidentType: "Task_Scam", complainantName: "Mumbai Victim", jurisdiction: "Mumbai", departmentId: ids.deptMum, status: "OPEN", amountDefrauded: 80000 },
      ],
    });

    const evHash = crypto.createHash("sha256").update("p3-exhibit").digest("hex");
    await prisma.evidence.create({
      data: { id: ids.evDel, caseId: ids.caseDel, fileName: "p3.txt", fileType: "TXT", mimeType: "text/plain", fileSize: 10, sha256Hash: evHash, clientHash: evHash, storagePath: `/uploads/raw/${evHash}.bin`, evidenceCategory: "CHAT", status: "ACCEPTED" },
    });

    // Shared entity across Delhi and Mumbai
    await prisma.caseEntity.createMany({
      data: [
        { caseId: ids.caseDel, entityType: "UPI", normalizedValue: `shared${runId}@okicici`, rawValue: `shared${runId}@okicici` },
        { caseId: ids.caseMum, entityType: "UPI", normalizedValue: `shared${runId}@okicici`, rawValue: `shared${runId}@okicici` },
      ],
    });

    // Seed department-specific audit logs
    await prisma.auditLog.createMany({
      data: [
        { officerId: ids.offDelSup, officerName: "P3 Del Supervisor", officerBadge: `P3-SUP-${runId}`, action: "VIEW_CASE", module: "Cases", targetType: "Case", targetId: ids.caseDel, details: `Delhi audit event ${runId}`, result: "SUCCESS", timestamp: new Date("2026-10-01T10:00:00Z") },
        { officerId: ids.offMumInv, officerName: "P3 Mum Investigator", officerBadge: `P3-MUM-${runId}`, action: "VIEW_CASE", module: "Cases", targetType: "Case", targetId: ids.caseMum, details: `Mumbai secret audit ${runId}`, result: "SUCCESS", timestamp: new Date("2026-10-02T10:00:00Z") },
      ],
    });

    serverProc = spawn("node", [".\\node_modules\\next\\dist\\bin\\next", "start", "-p", String(PORT)], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: PG_URL, PG_DATABASE_URL: PG_URL, EVIDENCE_STORAGE_PATH: TEST_UPLOAD_DIR, STRICT_AUTH: "true" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForServer(BASE_URL);

    const login = async (badge) => {
      const r = await apiReq("/api/auth/login", { method: "POST", body: JSON.stringify({ identifier: badge, password: TEST_PASS }) });
      assert.equal(r.status, 200, `Login failed for ${badge}: ${r.text}`);
      return extractCookie(r);
    };
    admCookie = await login(`P3-ADM-${runId}`);
    delSupCookie = await login(`P3-SUP-${runId}`);
    delInvCookie = await login(`P3-INV-${runId}`);
    delVwrCookie = await login(`P3-VWR-${runId}`);
    mumInvCookie = await login(`P3-MUM-${runId}`);
  });

  after(async () => {
    if (serverProc) serverProc.kill("SIGTERM");
    if (prisma) await prisma.$disconnect().catch(() => {});
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
  });

  it("1. Enforces database uniqueness & foreign-key constraints", async () => {
    await assert.rejects(() =>
      prisma.case.create({
        data: { caseNumber: `CASE-P3-DL-${runId}`, incidentType: "Task_Scam", complainantName: "Dup", jurisdiction: "Delhi NCR", departmentId: ids.deptDel },
      })
    );
    await assert.rejects(() =>
      prisma.caseEntity.create({
        data: { caseId: ids.caseDel, entityType: "UPI", normalizedValue: `shared${runId}@okicici`, rawValue: `shared${runId}@okicici` },
      })
    );
  });

  it("2. Forensic timeline handles WhatsApp DD/MM/YY, Bank SMS, ISO TZ offsets, midnight, DST, and invalid dates", () => {
    // Ambiguous DD/MM/YY: 08/09/26 -> Sept 8, 2026 11:44 IST = 06:14 UTC
    const wa = parseTimestamp("08/09/26, 11:44 am");
    assert.equal(wa.toISOString(), "2026-09-08T06:14:00.000Z");

    // Midnight boundary: 01/01/26, 12:00 am IST -> 2025-12-31T18:30:00.000Z
    const mid = parseTimestamp("01/01/26, 12:00 am");
    assert.equal(mid.toISOString(), "2025-12-31T18:30:00.000Z");

    // Bank SMS
    const sms = parseTimestamp("25-Aug-2026 17:02:08");
    assert.equal(sms.toISOString(), "2026-08-25T11:32:08.000Z");

    // ISO with timezone offsets & DST boundary
    const tz1 = parseTimestamp("2026-03-08T01:30:00-05:00");
    const tz2 = parseTimestamp("2026-03-08T12:00:00+05:30");
    assert.equal(tz1.toISOString(), "2026-03-08T06:30:00.000Z");
    assert.equal(tz2.toISOString(), "2026-03-08T06:30:00.000Z");

    // Invalid / missing timestamps throw
    assert.throws(() => parseTimestamp(""));
    assert.throws(() => parseTimestamp("invalid-date-xyz"));

    const sorted = normalizeTimeline([
      { caseId: "c1", evidenceId: "e1", rawTimestamp: "2026-09-09T00:00:00Z", description: "Transferred ₹1000", sourceType: "BANK_SMS" },
      { caseId: "c1", evidenceId: "e1", rawTimestamp: "08/09/26, 11:44 am", description: "Initial WhatsApp contact", sourceType: "WHATSAPP" },
    ]);
    assert.equal(sorted[0].phase, "CONTACT");
    assert.equal(sorted[1].phase, "PAYMENT");
  });

  it("3. Generates real parseable PDF reports (populated & empty cases) and enforces permissions", async () => {
    // VIEWER blocked
    assert.equal((await apiReq("/api/reports/generate", { method: "POST", body: JSON.stringify({ caseId: ids.caseDel, outputFormat: "PDF" }) }, delVwrCookie)).status, 403);
    // Cross-department blocked
    assert.equal((await apiReq("/api/reports/generate", { method: "POST", body: JSON.stringify({ caseId: ids.caseDel, outputFormat: "PDF" }) }, mumInvCookie)).status, 403);

    // Populated + empty case PDF generation
    for (const cid of [ids.caseDel, ids.caseEmpty]) {
      const gen = await apiReq("/api/reports/generate", { method: "POST", body: JSON.stringify({ caseId: cid, reportType: "INVESTIGATION_SUMMARY", outputFormat: "PDF" }) }, delInvCookie);
      assert.equal(gen.status, 201, gen.text);
      const rptId = gen.json.report.id;
      assert.ok(gen.json.report.fileSizeBytes > 0 && gen.json.report.fileSizeBytes < 2150000);

      const dl = await apiReq(`/api/reports/${rptId}/download`, {}, delInvCookie);
      assert.equal(dl.status, 200);
      assert.equal(dl.headers.get("content-type"), "application/pdf");
      assert.ok((dl.headers.get("content-disposition") || "").endsWith('.pdf"'));
      assert.equal(dl.buf.slice(0, 5).toString("ascii"), "%PDF-");

      // Parse generated PDF using pdf-parse to verify it is a valid, readable PDF
      const parser = new PDFParse({ data: dl.buf });
      const parsed = await parser.getText();
      assert.ok((parsed.text || "").includes(gen.json.report.reportNumber), "Parsed PDF must contain reportNumber");
    }
  });

  it("4. Audit API: supports combined filters, date validation, pagination, RBAC & department scoping", async () => {
    // 1. Unauthenticated -> 401
    assert.equal((await apiReq("/api/audit")).status, 401);
    // 2. Investigator -> 403
    assert.equal((await apiReq("/api/audit", {}, delInvCookie)).status, 403);

    // 3. Department-scoped Supervisor cannot see Mumbai audit logs
    const supAll = await apiReq("/api/audit?limit=50", {}, delSupCookie);
    assert.equal(supAll.status, 200);
    assert.equal(supAll.json.events.some((e) => e.details.includes(`Mumbai secret audit ${runId}`)), false);

    // 4. Combined user + q filter (regression BUG-02)
    const both = await apiReq(`/api/audit?user=P3-SUP-${runId}&q=${encodeURIComponent(`Delhi audit event ${runId}`)}`, {}, admCookie);
    assert.equal(both.status, 200);
    assert.equal(both.json.total, 1);

    // 5. Start/end date filters & empty result set
    const startOnly = await apiReq("/api/audit?startDate=2026-10-01T00:00:00Z", {}, admCookie);
    assert.equal(startOnly.status, 200);
    const endOnly = await apiReq("/api/audit?endDate=2026-10-03T00:00:00Z", {}, admCookie);
    assert.equal(endOnly.status, 200);
    const empty = await apiReq("/api/audit?q=NONEXISTENT_QUERY_XYZ_999", {}, admCookie);
    assert.equal(empty.status, 200);
    assert.equal(empty.json.total, 0);

    // 6. Invalid date -> 400
    assert.equal((await apiReq("/api/audit?startDate=not-a-date", {}, admCookie)).status, 400);
    assert.equal((await apiReq("/api/audit?endDate=not-a-date", {}, admCookie)).status, 400);

    // 7. Pagination boundaries
    const pg = await apiReq("/api/audit?page=1&limit=1", {}, admCookie);
    assert.equal(pg.status, 200);
    assert.equal(pg.json.events.length, 1);
  });

  it("5. Graph service enforces department scoping on /api/cases/:id/graph (no cross-dept leakage)", async () => {
    const g = await apiReq(`/api/cases/${ids.caseDel}/graph`, {}, delInvCookie);
    assert.equal(g.status, 200);
    const leakedCase = (g.json.nodes || []).find((n) => n.id === ids.caseMum || n.label === `CASE-P3-MH-${runId}`);
    assert.equal(leakedCase, undefined, "Graph leaked Mumbai case to Delhi officer!");
  });

  it("6. Security configuration: expired sessions, CSRF origin checks, and fail-closed secrets", async () => {
    // Expired session -> 401
    const expToken = crypto.randomBytes(16).toString("hex");
    await prisma.officerSession.create({
      data: { token: expToken, officerId: ids.offDelSup, expiresAt: new Date(Date.now() - 60_000), revoked: false },
    });
    const meExp = await apiReq("/api/auth/me", {}, `rakshak_session=${expToken}`);
    assert.equal(meExp.status, 401);

    // Cross-site CSRF header rejected with cookie auth
    const csrfRes = await apiReq("/api/reports/generate", {
      method: "POST",
      headers: { "Sec-Fetch-Site": "cross-site" },
      body: JSON.stringify({ caseId: ids.caseDel }),
    }, delInvCookie);
    assert.equal(csrfRes.status, 401);

    // computeKeyedDigest fails closed in production without secret
    const prevEnv = process.env.NODE_ENV;
    const prevSec = process.env.RAKSHAK_ENTITY_DIGEST_SECRET;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.RAKSHAK_ENTITY_DIGEST_SECRET;
      assert.throws(() => computeKeyedDigest("test-value"), /RAKSHAK_ENTITY_DIGEST_SECRET is required/);

      resetConfigCache();
      process.env.STRICT_AUTH = "false";
      assert.throws(() => validateEnvironment(), /STRICT_AUTH cannot be disabled/);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSec !== undefined) process.env.RAKSHAK_ENTITY_DIGEST_SECRET = prevSec;
      resetConfigCache();
    }
  });

  it("7. Extraction service does not fabricate pixel bounding boxes", async () => {
    const res = await extractEntities("Contact scammer@okicici or +919876543210", crypto.randomUUID(), "a".repeat(64));
    assert.ok(res.entities.length >= 2);
    for (const ent of res.entities) {
      assert.equal(ent.boundingBox, null);
    }
  });
});
