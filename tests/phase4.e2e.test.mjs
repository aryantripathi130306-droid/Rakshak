import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { PrismaClient as PrismaClientPg } from "@prisma/client-pg";
import { provisionAuthoritativeDatabase } from "../scripts/authoritative_migration_runner.mjs";
import { assertDemoSeedGuards, runDemoSeed } from "../scripts/seed_demo.mjs";

const nodeRequire = createRequire(process.cwd() + "/package.json");
const { PDFParse } = nodeRequire("pdf-parse");

const runId = crypto.randomBytes(3).toString("hex");
const TEST_DB = `rakshak_p4_${runId}`;
const PG_URL = `postgresql://postgres:change_me_in_vault@127.0.0.1:5432/${TEST_DB}`;
const PORT = 3004;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_UPLOAD_DIR = path.join(process.cwd(), "uploads", `p4_${runId}`);
const DEMO_PASS = `P4Demo_${crypto.randomBytes(6).toString("hex")}!`;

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

describe("RAKSHAK v3.0 Phase 4 — Synthetic Dataset Integration & E2E Intelligence", () => {
  let delInvCookie = "";
  let delAdmCookie = "";
  let delVwrCookie = "";
  let mumInvCookie = "";

  before(async () => {
    await provisionAuthoritativeDatabase(TEST_DB);
    prisma = new PrismaClientPg({ datasources: { db: { url: PG_URL } } });

    process.env.ALLOW_DEMO_SEED = "true";
    const seed1 = await runDemoSeed({ databaseUrl: PG_URL, storageDir: TEST_UPLOAD_DIR, officerPassword: DEMO_PASS });
    const seed2 = await runDemoSeed({ databaseUrl: PG_URL, storageDir: TEST_UPLOAD_DIR, officerPassword: DEMO_PASS });
    assert.deepEqual(seed1.counts, seed2.counts, "Second seed execution must be strictly idempotent");

    serverProc = spawn("node", [".\\node_modules\\next\\dist\\bin\\next", "start", "-p", String(PORT)], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: PG_URL, PG_DATABASE_URL: PG_URL, EVIDENCE_STORAGE_PATH: TEST_UPLOAD_DIR, STRICT_AUTH: "true" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForServer(BASE_URL);

    const login = async (badge) => {
      const r = await apiReq("/api/auth/login", { method: "POST", body: JSON.stringify({ identifier: badge, password: DEMO_PASS }) });
      assert.equal(r.status, 200, `Login failed for ${badge}: ${r.text}`);
      return extractCookie(r);
    };
    delInvCookie = await login("SYN-DL-INV");
    delAdmCookie = await login("SYN-DL-ADM");
    delVwrCookie = await login("SYN-DL-VWR");
    mumInvCookie = await login("SYN-MH-INV");
  });

  after(async () => {
    if (serverProc) serverProc.kill("SIGTERM");
    if (prisma) await prisma.$disconnect().catch(() => {});
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
  });

  it("1. Seeding guards refuse production NODE_ENV, missing ALLOW_DEMO_SEED, and prod DBs", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAllow = process.env.ALLOW_DEMO_SEED;
    try {
      process.env.NODE_ENV = "production";
      assert.throws(() => assertDemoSeedGuards(PG_URL), /prohibited when NODE_ENV=production/);

      process.env.NODE_ENV = "test";
      delete process.env.ALLOW_DEMO_SEED;
      assert.throws(() => assertDemoSeedGuards(PG_URL), /ALLOW_DEMO_SEED=true/);

      process.env.ALLOW_DEMO_SEED = "true";
      assert.throws(() => assertDemoSeedGuards("postgresql://postgres:x@127.0.0.1:5432/rakshak_prod"), /Refusing to seed/);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevAllow !== undefined) process.env.ALLOW_DEMO_SEED = prevAllow;
    }
  });

  it("2. Evidence integration: verifies real SHA-256 disk integrity and enforces access control", async () => {
    const vRes = await apiReq("/api/evidence/p4-evi-01/verify", { method: "POST" }, delInvCookie);
    assert.equal(vRes.status, 200);
    assert.equal(vRes.json.verified, true);

    // Cross-dept access blocked
    assert.equal((await apiReq("/api/evidence/p4-evi-01", {}, mumInvCookie)).status, 403);
    assert.equal((await apiReq("/api/evidence/p4-evi-04", {}, delInvCookie)).status, 403);
  });

  it("3. OCR pipeline processes real TXT, PDF (pdf-parse), and PNG (Tesseract) fixtures", async () => {
    const txtOcr = await apiReq("/api/evidence/p4-evi-01/ocr", { method: "POST", body: JSON.stringify({ forceReprocess: true }) }, delInvCookie);
    assert.equal(txtOcr.status, 200);
    assert.equal(txtOcr.json.artifact.engine, "TEXT_PARSER");
    assert.ok(txtOcr.json.candidateFactsCount >= 2);

    const pdfOcr = await apiReq("/api/evidence/p4-evi-02/ocr", { method: "POST", body: JSON.stringify({ forceReprocess: true }) }, delInvCookie);
    assert.equal(pdfOcr.status, 200, pdfOcr.text);
    assert.equal(pdfOcr.json.artifact.engine, "PDF_PARSE_V1");
    assert.ok(pdfOcr.json.artifact.rawText.includes("SYNTHETIC BANK STATEMENT"));

    const pngOcr = await apiReq("/api/evidence/p4-evi-03/ocr", { method: "POST", body: JSON.stringify({ forceReprocess: true }) }, delInvCookie);
    assert.equal(pngOcr.status, 200);
    assert.equal(pngOcr.json.artifact.engine, "TESSERACT_OCR_V5");
  });

  it("4. Cross-case graph & entity links reflect actual DB records with explainable reasons & tenancy", async () => {
    const gDel = await apiReq("/api/graph?caseId=p4-case-dl-01", {}, delInvCookie);
    assert.equal(gDel.status, 200);
    const hasDl2 = (gDel.json.nodes || []).some((n) => n.id === "p4-case-dl-02" || n.label === "SYN-DL-2026-002");
    assert.equal(hasDl2, true, "Expected Delhi linked case SYN-DL-2026-002 in graph");
    const leakedMum = (gDel.json.nodes || []).some((n) => n.id === "p4-case-mh-01" || n.label === "SYN-MH-2026-001");
    assert.equal(leakedMum, false, "Must not leak unauthorized Mumbai case in Delhi graph");
    assert.ok((gDel.json.edges || []).some((e) => e.explanation && e.explanation.includes("syn.mule@okicici")));
  });

  it("5. Forensic timeline returns UTC-normalized chronological events", async () => {
    const tl = await apiReq("/api/timeline", {}, delInvCookie);
    assert.equal(tl.status, 200);
    assert.equal(tl.json.events.length, 2);
    assert.equal(tl.json.events[0].timestamp, "2026-09-08T06:14:00.000Z");
    assert.equal(tl.json.events[0].phase, "CONTACT");
    assert.equal(tl.json.events[1].phase, "PAYMENT");
  });

  it("6. Report & Dossier exports (PDF, JSON, ZIP) work with RBAC enforcement", async () => {
    const gen = await apiReq("/api/reports/generate", { method: "POST", body: JSON.stringify({ caseId: "p4-case-dl-01", outputFormat: "PDF" }) }, delInvCookie);
    assert.equal(gen.status, 201);
    const dlPdf = await apiReq(`/api/reports/${gen.json.report.id}/download`, {}, delInvCookie);
    assert.equal(dlPdf.status, 200);
    assert.equal(dlPdf.headers.get("content-type"), "application/pdf");
    const parsed = await new PDFParse({ data: dlPdf.buf }).getText();
    assert.ok((parsed.text || "").includes("SYN-DL-2026-001"));

    const expJson = await apiReq("/api/cases/p4-case-dl-01/dossier/export", { method: "POST", body: JSON.stringify({ format: "JSON" }) }, delInvCookie);
    assert.equal(expJson.status, 200);
    const expZip = await apiReq("/api/cases/p4-case-dl-01/dossier/export", { method: "POST", body: JSON.stringify({ format: "ZIP" }) }, delInvCookie);
    assert.equal(expZip.status, 200);
    assert.equal(expZip.headers.get("content-type"), "application/zip");

    // VIEWER blocked
    assert.equal((await apiReq("/api/reports/generate", { method: "POST", body: JSON.stringify({ caseId: "p4-case-dl-01" }) }, delVwrCookie)).status, 403);
    // Audit accessible to Admin
    assert.equal((await apiReq("/api/audit?limit=10", {}, delAdmCookie)).status, 200);
  });
});
