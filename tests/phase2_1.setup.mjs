import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient as PrismaClientPg } from "@prisma/client-pg";
import { provisionAuthoritativeDatabase } from "../scripts/authoritative_migration_runner.mjs";

const runId = crypto.randomBytes(3).toString("hex");
const TEST_DB = `rakshak_p2_1_${runId}`;
const PG_URL = `postgresql://postgres:change_me_in_vault@127.0.0.1:5432/${TEST_DB}`;
const TEST_UPLOAD_DIR = path.join(process.cwd(), "uploads", `p2_1_${runId}`);
const TEST_PASS = `P21_${crypto.randomBytes(8).toString("hex")}!`;

await provisionAuthoritativeDatabase(TEST_DB);
const prisma = new PrismaClientPg({ datasources: { db: { url: PG_URL } } });

fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
const sampleText = `Rakshak Synthetic Forensic Exhibit ${runId}\nSuspect UPI: mule${runId}@okicici\nPhone: +919876543210\nIFSC: HDFC0001234\n`;
const sampleBuf = Buffer.from(sampleText, "utf8");
const sampleHash = crypto.createHash("sha256").update(sampleBuf).digest("hex");
fs.writeFileSync(path.join(TEST_UPLOAD_DIR, `${sampleHash}.bin`), sampleBuf);

const ids = {
  deptDel: crypto.randomUUID(),
  deptMum: crypto.randomUUID(),
  caseDel: crypto.randomUUID(),
  caseMum: crypto.randomUUID(),
  evDel: crypto.randomUUID(),
  clusterId: crypto.randomUUID(),
};

await prisma.department.createMany({
  data: [
    { id: ids.deptDel, code: `DL-P21-${runId}`, name: "Delhi Cyber Crime Cell (Test)", state: "Delhi", jurisdiction: "Delhi NCR", status: "ACTIVE" },
    { id: ids.deptMum, code: `MH-P21-${runId}`, name: "Mumbai Cyber Crime Branch (Test)", state: "Maharashtra", jurisdiction: "Mumbai", status: "ACTIVE" },
  ],
});

const hash = await bcrypt.hash(TEST_PASS, 10);
await prisma.officer.createMany({
  data: [
    { id: crypto.randomUUID(), badgeNumber: `P21-ADM-${runId}`, name: "Test Admin", email: `adm.${runId}@test.local`, passwordHash: hash, designation: "ACP", role: "ADMIN", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
    { id: crypto.randomUUID(), badgeNumber: `P21-SUP-${runId}`, name: "Test Supervisor", email: `sup.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "SUPERVISOR", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
    { id: crypto.randomUUID(), badgeNumber: `P21-VWR-${runId}`, name: "Test Viewer", email: `vwr.${runId}@test.local`, passwordHash: hash, designation: "Constable", role: "VIEWER", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "ACTIVE" },
    { id: crypto.randomUUID(), badgeNumber: `P21-MUM-${runId}`, name: "Mumbai Officer", email: `mum.${runId}@test.local`, passwordHash: hash, designation: "Inspector", role: "INVESTIGATOR", jurisdiction: "Mumbai", departmentId: ids.deptMum, status: "ACTIVE" },
  ],
});

await prisma.case.createMany({
  data: [
    { id: ids.caseDel, caseNumber: `CASE-P21-DL-${runId}`, incidentType: "Task_Scam", complainantName: "Synthetic Complainant DL", jurisdiction: "Delhi NCR", departmentId: ids.deptDel, status: "OPEN", amountDefrauded: 75000, officerName: "Test Supervisor", officerBadge: `P21-SUP-${runId}` },
    { id: ids.caseMum, caseNumber: `CASE-P21-MH-${runId}`, incidentType: "Investment_Fraud", complainantName: "Synthetic Complainant MH", jurisdiction: "Mumbai", departmentId: ids.deptMum, status: "OPEN", amountDefrauded: 120000 },
  ],
});

await prisma.evidence.create({
  data: {
    id: ids.evDel,
    caseId: ids.caseDel,
    fileName: `chat_exhibit_${runId}.txt`,
    fileType: "TXT",
    mimeType: "text/plain",
    fileSize: sampleBuf.length,
    sha256Hash: sampleHash,
    clientHash: sampleHash,
    storagePath: `/uploads/raw/${sampleHash}.bin`,
    evidenceCategory: "CHAT",
    status: "ACCEPTED",
  },
});

await prisma.extractedFact.create({
  data: {
    evidenceId: ids.evDel,
    caseId: ids.caseDel,
    factAssertion: "Suspect UPI handle extracted",
    entityType: "UPI",
    rawValue: `mule${runId}@okicici`,
    normalizedValue: `mule${runId}@okicici`,
    confidence: 0.98,
    sourceHash: sampleHash,
  },
});

await prisma.caseEntity.createMany({
  data: [
    { caseId: ids.caseDel, entityType: "UPI", normalizedValue: `mule${runId}@okicici`, rawValue: `mule${runId}@okicici` },
    { caseId: ids.caseMum, entityType: "UPI", normalizedValue: `mule${runId}@okicici`, rawValue: `mule${runId}@okicici` },
  ],
});

await prisma.timelineEvent.createMany({
  data: [
    { caseId: ids.caseDel, evidenceId: ids.evDel, timestamp: new Date("2026-09-08T06:14:00.000Z"), description: "Initial job offer on WhatsApp", sourceType: "WHATSAPP", phase: "CONTACT" },
    { caseId: ids.caseDel, evidenceId: ids.evDel, timestamp: new Date("2026-09-09T11:30:00.000Z"), description: "Transferred ₹75,000 via UPI", sourceType: "BANK_SMS", phase: "PAYMENT" },
  ],
});

await prisma.caseCluster.create({
  data: { id: ids.clusterId, name: `Syndicate-${runId}`, theme: "Task_Scam", status: "ACTIVE", confidence: "PROBABLE" },
});
await prisma.clusterMembership.create({
  data: { clusterId: ids.clusterId, caseId: ids.caseDel, reason: "Shared UPI" },
});

await prisma.$disconnect();

console.log(JSON.stringify({
  TEST_DB,
  PG_URL,
  TEST_UPLOAD_DIR,
  TEST_PASS,
  SUP_BADGE: `P21-SUP-${runId}`,
  ADM_BADGE: `P21-ADM-${runId}`,
  VWR_BADGE: `P21-VWR-${runId}`,
  MUM_BADGE: `P21-MUM-${runId}`,
  CASE_DEL: `CASE-P21-DL-${runId}`,
  CASE_DEL_ID: ids.caseDel,
  CASE_MUM_ID: ids.caseMum,
  EV_DEL_ID: ids.evDel,
  SAMPLE_HASH: sampleHash,
}, null, 2));
