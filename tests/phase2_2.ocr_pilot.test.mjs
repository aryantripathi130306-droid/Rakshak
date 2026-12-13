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
const TEST_DB = `rakshak_p2_2_${runId}`;
const PG_URL = `postgresql://postgres:change_me_in_vault@127.0.0.1:5432/${TEST_DB}`;
const PORT = 3002;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_UPLOAD_DIR = path.join(process.cwd(), "uploads", `p2_2_${runId}`);
const TEST_PASS = `P22_${crypto.randomBytes(8).toString("hex")}!`;

let prisma;
let serverProc;

async function apiReq(urlPath, options = {}, cookie = "") {
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
    ...(cookie ? { Cookie: cookie } : {}),
    ...options.headers,
  };
  const res = await fetch(`${BASE_URL}${urlPath}`, { ...options, headers });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, headers: res.headers, json, text };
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

// Minimal 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

describe("RAKSHAK v3.0 Phase 2.2 — OCR Workflow & Pilot Readiness Verification", () => {
  let admCookie = "";
  let invCookie = "";
  let vwrCookie = "";
  let mumCookie = "";

  const ids = {
    deptDel: crypto.randomUUID(),
    deptMum: crypto.randomUUID(),
    caseDel: crypto.randomUUID(),
    evTxt: crypto.randomUUID(),
    evPng: crypto.randomUUID(),
    evBadPdf: crypto.randomUUID(),
    evUnsupported: crypto.randomUUID(),
  };

  before(async () => {
    await provisionAuthoritativeDatabase(TEST_DB);
    prisma = new PrismaClientPg({ datasources: { db: { url: PG_URL } } });
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });

    await prisma.department.createMany({
      data: [
        { id: ids.deptDel, code: `DL-22-${runId}`, name: "Delhi Cell", state: "Delhi", jurisdiction: "Delhi NCR", status: "ACTIVE" },
        { id: ids.deptMum, code: `MH-22-${runId}`, name: "Mumbai Cell", state: "Maharashtra", jurisdiction: "Mumbai", status: "ACTIVE" },
      ],
    });

    const hash = await bcrypt.hash(TEST_PASS, 10);
    await prisma.officer.createMany({
      data: [
        { id: crypto.randomUUID(), badgeNumber: `P22-ADM-${runId}`, name: "P22 Admin", email: `adm.${runId}@test.local`, passwordHash: hash, designation: "ACP", role: "ADMIN", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: crypto.randomUUID(), badgeNumber: `P22-INV-${runId}`, name: "P22 Investigator", email: `inv.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: crypto.randomUUID(), badgeNumber: `P22-VWR-${runId}`, name: "P22 Viewer", email: `vwr.${runId}@test.local`, passwordHash: hash, designation: "Constable", role: "VIEWER", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
        { id: crypto.randomUUID(), badgeNumber: `P22-MUM-${runId}`, name: "P22 Mumbai", email: `mum.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Mumbai", departmentId: ids.deptMum, status: "ACTIVE" },
      ],
    });

    await prisma.case.create({
      data: { id: ids.caseDel, caseNumber: `CASE-P22-${runId}`, incidentType: "Task_Scam", complainantName: "Synthetic Victim", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "OPEN" },
    });

    const writeBlob = (buf) => {
      const h = crypto.createHash("sha256").update(buf).digest("hex");
      fs.writeFileSync(path.join(TEST_UPLOAD_DIR, `${h}.bin`), buf);
      return h;
    };

    const txtBuf = Buffer.from(`Suspect contacted victim.\nUPI: fraud${runId}@okicici\nPhone: +919876543210\nIFSC: HDFC0001234\n`, "utf8");
    const txtHash = writeBlob(txtBuf);
    const pngHash = writeBlob(TINY_PNG);
    const badPdfBuf = Buffer.from("%PDF-1.4\nCORRUPT_UNREADABLE_BINARY_DATA", "utf8");
    const badPdfHash = writeBlob(badPdfBuf);
    const binBuf = Buffer.from("RAW_AUDIO_STREAM_BYTES", "utf8");
    const binHash = writeBlob(binBuf);

    await prisma.evidence.createMany({
      data: [
        { id: ids.evTxt, caseId: ids.caseDel, fileName: "chat.txt", fileType: "TXT", mimeType: "text/plain", fileSize: txtBuf.length, sha256Hash: txtHash, clientHash: txtHash, storagePath: `/uploads/raw/${txtHash}.bin`, evidenceCategory: "CHAT", status: "ACCEPTED" },
        { id: ids.evPng, caseId: ids.caseDel, fileName: "scan.png", fileType: "PNG", mimeType: "image/png", fileSize: TINY_PNG.length, sha256Hash: pngHash, clientHash: pngHash, storagePath: `/uploads/raw/${pngHash}.bin`, evidenceCategory: "OTHER", status: "ACCEPTED" },
        { id: ids.evBadPdf, caseId: ids.caseDel, fileName: "corrupt.pdf", fileType: "PDF", mimeType: "application/pdf", fileSize: badPdfBuf.length, sha256Hash: badPdfHash, clientHash: badPdfHash, storagePath: `/uploads/raw/${badPdfHash}.bin`, evidenceCategory: "DOCUMENT", status: "ACCEPTED" },
        { id: ids.evUnsupported, caseId: ids.caseDel, fileName: "clip.mp3", fileType: "MP3", mimeType: "audio/mpeg", fileSize: binBuf.length, sha256Hash: binHash, clientHash: binHash, storagePath: `/uploads/raw/${binHash}.bin`, evidenceCategory: "AUDIO", status: "ACCEPTED" },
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
    admCookie = await login(`P22-ADM-${runId}`);
    invCookie = await login(`P22-INV-${runId}`);
    vwrCookie = await login(`P22-VWR-${runId}`);
    mumCookie = await login(`P22-MUM-${runId}`);
  });

  after(async () => {
    if (serverProc) serverProc.kill("SIGTERM");
    if (prisma) await prisma.$disconnect().catch(() => {});
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
  });

  it("Task 1 (OCR): enforces 401/403 on GET & POST /api/evidence/:id/ocr", async () => {
    assert.equal((await apiReq(`/api/evidence/${ids.evTxt}/ocr`)).status, 401);
    assert.equal((await apiReq(`/api/evidence/${ids.evTxt}/ocr`, { method: "POST" })).status, 401);
    assert.equal((await apiReq(`/api/evidence/${ids.evTxt}/ocr`, { method: "POST" }, vwrCookie)).status, 403);
    assert.equal((await apiReq(`/api/evidence/${ids.evTxt}/ocr`, {}, mumCookie)).status, 403);
    assert.equal((await apiReq(`/api/evidence/${ids.evTxt}/ocr`, { method: "POST" }, mumCookie)).status, 403);
  });

  it("Task 1 (OCR): extracts text & entities from text evidence and handles deduplicated re-runs", async () => {
    const post1 = await apiReq(`/api/evidence/${ids.evTxt}/ocr`, { method: "POST", body: JSON.stringify({ forceReprocess: false }) }, invCookie);
    assert.equal(post1.status, 200, post1.text);
    assert.equal(post1.json.success, true);
    assert.ok(post1.json.candidateFactsCount >= 2, "Expected UPI and PHONE/IFSC extracted");

    const getRes = await apiReq(`/api/evidence/${ids.evTxt}/ocr`, {}, invCookie);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.json.ocr.status, "COMPLETED");
    assert.ok(getRes.json.ocr.rawText.includes(`fraud${runId}@okicici`));

    // Repeated call without forceReprocess returns existing artifact without duplicating facts
    const post2 = await apiReq(`/api/evidence/${ids.evTxt}/ocr`, { method: "POST", body: JSON.stringify({ forceReprocess: false }) }, invCookie);
    assert.equal(post2.status, 200);
    assert.equal(post2.json.artifact.id, post1.json.artifact.id);
  });

  it("Task 1 (OCR): processes PNG via Tesseract, handles corrupt PDF & unsupported MP3 without fabricating output", async () => {
    const pngRes = await apiReq(`/api/evidence/${ids.evPng}/ocr`, { method: "POST", body: JSON.stringify({ forceReprocess: true }) }, invCookie);
    assert.equal(pngRes.status, 200);
    assert.equal(pngRes.json.artifact.engine, "TESSERACT_OCR_V5");

    const badPdfRes = await apiReq(`/api/evidence/${ids.evBadPdf}/ocr`, { method: "POST", body: JSON.stringify({ forceReprocess: true }) }, invCookie);
    assert.equal(badPdfRes.status, 500);
    assert.ok(badPdfRes.json.error.includes("Forensic OCR execution failed"));
    const badPdfGet = await apiReq(`/api/evidence/${ids.evBadPdf}/ocr`, {}, invCookie);
    assert.equal(badPdfGet.status, 200);
    assert.equal(badPdfGet.json.ocr.status, "FAILED");

    const unsupRes = await apiReq(`/api/evidence/${ids.evUnsupported}/ocr`, { method: "POST", body: JSON.stringify({ forceReprocess: true }) }, invCookie);
    assert.equal(unsupRes.status, 400);
  });

  it("Task 2 (Pilot Readiness & Feedback): enforces auth/RBAC, validates feedback, persists & updates status", async () => {
    // Unauthenticated rejected
    assert.equal((await apiReq("/api/pilot-readiness")).status, 401);
    assert.equal((await apiReq("/api/feedback")).status, 401);

    // Authenticated GET readiness
    const rGet = await apiReq("/api/pilot-readiness", {}, invCookie);
    assert.equal(rGet.status, 200);
    assert.equal(rGet.json.kpi.systemStats.cases, 1);

    // Ordinary user (VIEWER / INVESTIGATOR) cannot record readiness sign-off
    assert.equal((await apiReq("/api/pilot-readiness", { method: "POST", body: JSON.stringify({ signOffId: "signoff-owner", status: "Approved" }) }, vwrCookie)).status, 403);
    assert.equal((await apiReq("/api/pilot-readiness", { method: "POST", body: JSON.stringify({ signOffId: "signoff-owner", status: "Approved" }) }, invCookie)).status, 403);

    // Admin can record sign-off
    const rPost = await apiReq("/api/pilot-readiness", { method: "POST", body: JSON.stringify({ signOffId: "signoff-owner", status: "Approved", comments: "Verified in P2.2" }) }, admCookie);
    assert.equal(rPost.status, 200);

    // Invalid feedback rejected (400)
    const badFb = await apiReq("/api/feedback", { method: "POST", body: JSON.stringify({ title: "Hi", module: "OCR_EXTRACTION", description: "Short" }) }, invCookie);
    assert.equal(badFb.status, 400);

    // Valid feedback persisted
    const goodFb = await apiReq("/api/feedback", {
      method: "POST",
      body: JSON.stringify({ title: `OCR Check ${runId}`, module: "OCR_EXTRACTION", description: "Verified OCR extraction workflow on synthetic evidence.", severity: "MEDIUM" }),
    }, invCookie);
    assert.equal(goodFb.status, 201);
    const fbId = goodFb.json.item.id;

    // VIEWER cannot update feedback status
    assert.equal((await apiReq(`/api/feedback/${fbId}`, { method: "PATCH", body: JSON.stringify({ status: "RESOLVED" }) }, vwrCookie)).status, 403);

    // ADMIN updates feedback status
    const patchFb = await apiReq(`/api/feedback/${fbId}`, { method: "PATCH", body: JSON.stringify({ status: "TRIAGED", resolutionNotes: "Reviewed by admin" }) }, admCookie);
    assert.equal(patchFb.status, 200);
    assert.equal(patchFb.json.item.status, "TRIAGED");
  });
});
