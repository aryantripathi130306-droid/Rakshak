// ─────────────────────────────────────────────────────────────────────────────
// scripts/seed_demo.mjs
// Rakshak v3.0 — Phase 4 Guarded, Idempotent Synthetic Dataset Seeder
//
// Security Guards:
// 1. Refuses execution when NODE_ENV === "production".
// 2. Requires explicit ALLOW_DEMO_SEED === "true".
// 3. Refuses execution against any non-test/non-demo database target.
// 4. Never logs passwords, tokens, or unredacted connection strings.
// 5. Never overwrites existing officer credentials or truncates existing data.
// ─────────────────────────────────────────────────────────────────────────────
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { jsPDF } from "jspdf";
import { PrismaClient as PrismaClientPg } from "@prisma/client-pg";
import { redactSecretUrl } from "../lib/env.ts";
import { sha256OfBuffer } from "../lib/crypto.ts";
import { LocalFilesystemStorageAdapter } from "../services/storageAdapter.ts";
import { parseTimestamp, classifyPhase } from "../services/timelineService.ts";

export function assertDemoSeedGuards(dbUrl) {
  if (process.env.NODE_ENV?.trim() === "production") {
    throw new Error("SAFETY ABORT: Synthetic demo seeding is strictly prohibited when NODE_ENV=production.");
  }
  if (process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error("SAFETY ABORT: Explicit ALLOW_DEMO_SEED=true environment permission is required.");
  }
  if (!dbUrl || (!dbUrl.startsWith("postgresql://") && !dbUrl.startsWith("postgres://"))) {
    throw new Error("SAFETY ABORT: A PostgreSQL DATABASE_URL / PG_DATABASE_URL is required.");
  }
  const dbName = new URL(dbUrl).pathname.replace(/^\//, "");
  const isSafeTarget =
    dbName === "rakshak_demo" ||
    dbName.endsWith("_test") ||
    dbName.endsWith("_demo") ||
    dbName.startsWith("rakshak_p4_");
  if (!isSafeTarget || /prod/i.test(dbName)) {
    throw new Error(`SAFETY ABORT: Refusing to seed non-isolated or production-like database '${dbName}'.`);
  }
  return dbName;
}

function buildValidPdfBuffer(title, lines) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(title, 14, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  let y = 28;
  for (const line of lines) {
    doc.text(line, 14, y);
    y += 7;
  }
  return Buffer.from(doc.output("arraybuffer"));
}

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

export async function runDemoSeed(options = {}) {
  const dbUrl = options.databaseUrl || process.env.PG_DATABASE_URL || process.env.DATABASE_URL;
  const dbName = assertDemoSeedGuards(dbUrl);
  const storageDir = options.storageDir || process.env.EVIDENCE_STORAGE_PATH || path.resolve("uploads", "synthetic_phase4_demo");
  const demoPass = options.officerPassword || process.env.DEMO_OFFICER_PASSWORD || `SynDemo_${crypto.randomBytes(6).toString("hex")}!`;

  fs.mkdirSync(storageDir, { recursive: true });
  const storage = new LocalFilesystemStorageAdapter(storageDir);
  const prisma = new PrismaClientPg({ datasources: { db: { url: dbUrl } } });

  console.log(`▶ Seeding synthetic dataset into '${dbName}' (${redactSecretUrl(dbUrl)})...`);

  try {
    // 1. Departments (Idempotent upsert)
    const deptDel = await prisma.department.upsert({
      where: { code: "SYN-DL-01" },
      update: {},
      create: {
        id: "p4-dept-del",
        code: "SYN-DL-01",
        name: "Delhi Synthetic Cyber Cell",
        state: "Delhi",
        jurisdiction: "Delhi NCR",
        status: "ACTIVE",
      },
    });
    const deptMum = await prisma.department.upsert({
      where: { code: "SYN-MH-01" },
      update: {},
      create: {
        id: "p4-dept-mum",
        code: "SYN-MH-01",
        name: "Mumbai Synthetic Cyber Wing",
        state: "Maharashtra",
        jurisdiction: "Mumbai",
        status: "ACTIVE",
      },
    });

    // 2. Officers (Never overwrite existing officer credentials)
    const passHash = await bcrypt.hash(demoPass, 10);
    const officerSpecs = [
      { id: "p4-off-del-adm", badgeNumber: "SYN-DL-ADM", name: "Synthetic Delhi Admin", email: "syn.adm.dl@demo.rakshak.local", designation: "ACP", role: "ADMIN", jurisdiction: "Delhi NCR", departmentId: deptDel.id },
      { id: "p4-off-del-inv", badgeNumber: "SYN-DL-INV", name: "Synthetic Delhi Investigator", email: "syn.inv.dl@demo.rakshak.local", designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Delhi NCR", departmentId: deptDel.id },
      { id: "p4-off-del-vwr", badgeNumber: "SYN-DL-VWR", name: "Synthetic Delhi Viewer", email: "syn.vwr.dl@demo.rakshak.local", designation: "Constable", role: "VIEWER", jurisdiction: "Delhi NCR", departmentId: deptDel.id },
      { id: "p4-off-mum-inv", badgeNumber: "SYN-MH-INV", name: "Synthetic Mumbai Investigator", email: "syn.inv.mh@demo.rakshak.local", designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Mumbai", departmentId: deptMum.id },
    ];

    for (const o of officerSpecs) {
      await prisma.officer.upsert({
        where: { badgeNumber: o.badgeNumber },
        update: {}, // Preserve existing credentials & status
        create: { ...o, passwordHash: passHash, status: "ACTIVE" },
      });
    }

    // 3. Synthetic Cases
    const caseSpecs = [
      { id: "p4-case-dl-01", caseNumber: "SYN-DL-2026-001", incidentType: "Task_Scam", complainantName: "Synthetic Complainant A", jurisdiction: "Delhi NCR", departmentId: deptDel.id, status: "OPEN", amountDefrauded: 65000, officerName: "Synthetic Delhi Investigator", officerBadge: "SYN-DL-INV" },
      { id: "p4-case-dl-02", caseNumber: "SYN-DL-2026-002", incidentType: "Investment_Fraud", complainantName: "Synthetic Complainant B", jurisdiction: "Delhi NCR", departmentId: deptDel.id, status: "UNDER_INQUIRY", amountDefrauded: 140000, officerName: "Synthetic Delhi Investigator", officerBadge: "SYN-DL-INV" },
      { id: "p4-case-mh-01", caseNumber: "SYN-MH-2026-001", incidentType: "Task_Scam", complainantName: "Synthetic Complainant C", jurisdiction: "Mumbai", departmentId: deptMum.id, status: "OPEN", amountDefrauded: 95000, officerName: "Synthetic Mumbai Investigator", officerBadge: "SYN-MH-INV" },
    ];

    for (const c of caseSpecs) {
      await prisma.case.upsert({
        where: { caseNumber: c.caseNumber },
        update: {},
        create: { ...c, description: "SYNTHETIC_DEMO_DATASET: Controlled verification fixture." },
      });
    }

    // 4. Real Evidence Fixtures via Storage Adapter + Chained Custody Events
    const chatBuf = Buffer.from(
      "SYNTHETIC_WHATSAPP_EXPORT\n[08/09/26, 11:44 am] Contact: Initial part-time task offer\nUPI: syn.mule@okicici\nPhone: +919811000901\nEmail: ops.syn@example.invalid\n",
      "utf8"
    );
    const pdfBuf = buildValidPdfBuffer("SYNTHETIC BANK STATEMENT", [
      "SYNTHETIC_DEMO_DATASET — DO NOT TREAT AS REAL EVIDENCE",
      "Account Holder: Synthetic Complainant B",
      "Beneficiary UPI: syn.mule@okicici",
      "Reference Phone: +919811000901",
      "Amount Transferred: INR 140,000",
    ]);
    const mumBuf = Buffer.from(
      "SYNTHETIC_MUMBAI_EXHIBIT\nSuspect Phone: +919811000901\nEmail: ops.syn@example.invalid\n",
      "utf8"
    );

    const evidenceFixtures = [
      { id: "p4-evi-01", caseId: "p4-case-dl-01", fileName: "syn_whatsapp_chat.txt", fileType: "TXT", mimeType: "text/plain", category: "CHAT", buf: chatBuf },
      { id: "p4-evi-02", caseId: "p4-case-dl-02", fileName: "syn_bank_statement.pdf", fileType: "PDF", mimeType: "application/pdf", category: "UPI_FINANCIAL", buf: pdfBuf },
      { id: "p4-evi-03", caseId: "p4-case-dl-01", fileName: "syn_screenshot.png", fileType: "PNG", mimeType: "image/png", category: "CRIME_SCENE_PHOTO", buf: TINY_PNG },
      { id: "p4-evi-04", caseId: "p4-case-mh-01", fileName: "syn_mumbai_log.txt", fileType: "TXT", mimeType: "text/plain", category: "CHAT", buf: mumBuf },
    ];

    for (const ev of evidenceFixtures) {
      const serverHash = sha256OfBuffer(ev.buf);
      const writeRes = await storage.storeEvidence(ev.buf, serverHash);
      await storage.retrieveEvidence(serverHash, true);

      const existingEv = await prisma.evidence.findUnique({ where: { id: ev.id } });
      if (!existingEv) {
        await prisma.$transaction(async (tx) => {
          await tx.evidence.create({
            data: {
              id: ev.id,
              caseId: ev.caseId,
              fileName: ev.fileName,
              fileType: ev.fileType,
              mimeType: ev.mimeType,
              fileSize: ev.buf.length,
              sha256Hash: serverHash,
              clientHash: serverHash,
              storagePath: writeRes.storagePath,
              evidenceCategory: ev.category,
              status: "ACCEPTED",
              metadata: JSON.stringify({ syntheticSource: "seed_demo_v4", disclaimer: "Synthetic test fixture" }),
            },
          });

          const evDigest = crypto.createHash("sha256").update(`INTAKE:${ev.id}:${serverHash}`).digest("hex");
          await tx.custodyEvent.create({
            data: {
              id: `p4-cust-${ev.id}`,
              evidenceId: ev.id,
              sequenceNumber: 1,
              eventType: "INTAKE_UPLOAD",
              actor: "Synthetic Seeder (seed_demo)",
              action: `Ingested synthetic fixture ${ev.fileName} (${ev.buf.length} bytes)`,
              result: "VERIFIED",
              prevEventHash: "0".repeat(64),
              eventHash: evDigest,
            },
          });
        });
      }
    }

    // 5. Entities & Shared Cross-Case Indicators (Phone, Email, UPI, plus Unrelated)
    const entities = [
      { id: "p4-ce-01", caseId: "p4-case-dl-01", entityType: "UPI", normalizedValue: "syn.mule@okicici", rawValue: "syn.mule@okicici" },
      { id: "p4-ce-02", caseId: "p4-case-dl-02", entityType: "UPI", normalizedValue: "syn.mule@okicici", rawValue: "syn.mule@okicici" },
      { id: "p4-ce-03", caseId: "p4-case-dl-01", entityType: "PHONE", normalizedValue: "+919811000901", rawValue: "9811000901" },
      { id: "p4-ce-04", caseId: "p4-case-mh-01", entityType: "PHONE", normalizedValue: "+919811000901", rawValue: "+919811000901" },
      { id: "p4-ce-05", caseId: "p4-case-dl-01", entityType: "EMAIL", normalizedValue: "ops.syn@example.invalid", rawValue: "ops.syn@example.invalid" },
      { id: "p4-ce-06", caseId: "p4-case-mh-01", entityType: "EMAIL", normalizedValue: "ops.syn@example.invalid", rawValue: "ops.syn@example.invalid" },
      { id: "p4-ce-07", caseId: "p4-case-dl-02", entityType: "DOMAIN", normalizedValue: "unrelated-syn.example.invalid", rawValue: "unrelated-syn.example.invalid" },
    ];
    for (const ce of entities) {
      await prisma.caseEntity.upsert({
        where: { caseId_entityType_normalizedValue: { caseId: ce.caseId, entityType: ce.entityType, normalizedValue: ce.normalizedValue } },
        update: {},
        create: ce,
      });
    }

    // ExtractedFacts for UI entity explorer
    const chatHash = sha256OfBuffer(chatBuf);
    const pdfHash = sha256OfBuffer(pdfBuf);
    const facts = [
      { id: "p4-fact-01", evidenceId: "p4-evi-01", caseId: "p4-case-dl-01", factAssertion: "Synthetic UPI in WhatsApp chat", entityType: "UPI", rawValue: "syn.mule@okicici", normalizedValue: "syn.mule@okicici", confidence: 0.98, sourceHash: chatHash },
      { id: "p4-fact-02", evidenceId: "p4-evi-01", caseId: "p4-case-dl-01", factAssertion: "Synthetic Phone in WhatsApp chat", entityType: "PHONE", rawValue: "+919811000901", normalizedValue: "+919811000901", confidence: 0.98, sourceHash: chatHash },
      { id: "p4-fact-03", evidenceId: "p4-evi-02", caseId: "p4-case-dl-02", factAssertion: "Synthetic UPI in PDF statement", entityType: "UPI", rawValue: "syn.mule@okicici", normalizedValue: "syn.mule@okicici", confidence: 0.99, sourceHash: pdfHash },
    ];
    for (const f of facts) {
      await prisma.extractedFact.upsert({ where: { id: f.id }, update: {}, create: f });
    }

    // Explainable EntityLinks (Confirmed vs Candidate)
    await prisma.entityLink.upsert({
      where: {
        sourceCaseId_targetCaseId_entityType_normalizedValue_linkType: {
          sourceCaseId: "p4-case-dl-01",
          targetCaseId: "p4-case-dl-02",
          entityType: "UPI",
          normalizedValue: "syn.mule@okicici",
          linkType: "EXACT_IDENTIFIER_MATCH",
        },
      },
      update: {},
      create: {
        id: "p4-link-01",
        sourceCaseId: "p4-case-dl-01",
        targetCaseId: "p4-case-dl-02",
        entityType: "UPI",
        normalizedValue: "syn.mule@okicici",
        linkType: "EXACT_IDENTIFIER_MATCH",
        matchRule: "RULE_EXACT_NORM_IDENTIFIER",
        explanation: "Potential association: both synthetic cases reference UPI syn.mule@okicici (requires investigator verification).",
        status: "CONFIRMED",
        confidenceCategory: "ANALYST_CONFIRMED",
      },
    });
    await prisma.entityLink.upsert({
      where: {
        sourceCaseId_targetCaseId_entityType_normalizedValue_linkType: {
          sourceCaseId: "p4-case-dl-01",
          targetCaseId: "p4-case-mh-01",
          entityType: "PHONE",
          normalizedValue: "+919811000901",
          linkType: "EXACT_IDENTIFIER_MATCH",
        },
      },
      update: {},
      create: {
        id: "p4-link-02",
        sourceCaseId: "p4-case-dl-01",
        targetCaseId: "p4-case-mh-01",
        entityType: "PHONE",
        normalizedValue: "+919811000901",
        linkType: "EXACT_IDENTIFIER_MATCH",
        matchRule: "RULE_EXACT_NORM_IDENTIFIER",
        explanation: "Candidate cross-jurisdiction indicator: shared phone +919811000901 (not proof of criminal involvement).",
        status: "CANDIDATE",
        confidenceCategory: "POTENTIAL_MATCH",
      },
    });

    // 6. Timeline Events via timelineService
    const tlSpecs = [
      { id: "p4-tl-01", caseId: "p4-case-dl-01", evidenceId: "p4-evi-01", rawTs: "08/09/26, 11:44 am", desc: "Initial WhatsApp task offer (synthetic)", sourceType: "WHATSAPP" },
      { id: "p4-tl-02", caseId: "p4-case-dl-02", evidenceId: "p4-evi-02", rawTs: "09-Sep-2026 16:30:00", desc: "Transferred ₹140,000 via UPI (synthetic)", sourceType: "BANK_SMS" },
    ];
    for (const t of tlSpecs) {
      const ts = parseTimestamp(t.rawTs);
      const phase = classifyPhase(t.desc);
      await prisma.timelineEvent.upsert({
        where: { id: t.id },
        update: {},
        create: { id: t.id, caseId: t.caseId, evidenceId: t.evidenceId, timestamp: ts, description: t.desc, sourceType: t.sourceType, phase },
      });
    }

    const counts = {
      departments: await prisma.department.count(),
      officers: await prisma.officer.count(),
      cases: await prisma.case.count(),
      evidence: await prisma.evidence.count(),
      custodyEvents: await prisma.custodyEvent.count(),
      caseEntities: await prisma.caseEntity.count(),
      entityLinks: await prisma.entityLink.count(),
      timelineEvents: await prisma.timelineEvent.count(),
    };

    console.log("✓ Synthetic demo seeding complete:", JSON.stringify(counts));
    return { counts, storageDir };
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  runDemoSeed().catch((err) => {
    console.error("FATAL:", err.message);
    process.exit(1);
  });
}
