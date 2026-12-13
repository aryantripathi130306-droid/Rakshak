import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  sha256OfBuffer,
  sha256OfString,
  isValidSha256,
  assertHashIntegrity,
  HashMismatchError,
} from "../lib/crypto.ts";

import {
  parseTimestamp,
  classifyPhase,
  normalizeTimeline,
} from "../services/timelineService.ts";

import {
  normalisePhone,
  normaliseUpi,
  normaliseIfsc,
  normaliseEmail,
  normaliseDomain,
} from "../lib/validators.ts";

import {
  hasPermission,
  canAccessDepartment,
  canAccessCase,
  canManageOfficer,
} from "../lib/accessControl.ts";

describe("lib/crypto", () => {
  it("computes deterministic SHA-256 digests and validates format", () => {
    const h1 = sha256OfString("rakshak-evidence");
    const h2 = sha256OfBuffer(Buffer.from("rakshak-evidence", "utf8"));
    assert.equal(h1, h2);
    assert.equal(isValidSha256(h1), true);
    assert.equal(isValidSha256("not-a-hash"), false);
  });

  it("throws HashMismatchError when client and server hashes differ", () => {
    const h1 = sha256OfString("alpha");
    const h2 = sha256OfString("beta");
    assert.doesNotThrow(() => assertHashIntegrity(h1, h1.toUpperCase()));
    assert.throws(() => assertHashIntegrity(h1, h2), HashMismatchError);
  });
});

describe("services/timelineService", () => {
  it("parses WhatsApp DD/MM/YY without MM/DD ambiguity (regression BUG-03)", () => {
    // 08/09/26 in DD/MM/YY is September 8, 2026 11:44 AM IST (06:14 UTC)
    const d = parseTimestamp("08/09/26, 11:44 am");
    assert.equal(d.getUTCFullYear(), 2026);
    assert.equal(d.getUTCMonth(), 8); // 0-indexed: 8 = September
    assert.equal(d.getUTCDate(), 8);
    assert.equal(d.getUTCHours(), 6);
    assert.equal(d.getUTCMinutes(), 14);
  });

  it("parses Bank SMS and ISO-8601 timestamps and rejects invalid input", () => {
    const sms = parseTimestamp("25-Aug-2026 17:02:08");
    assert.equal(sms.getUTCFullYear(), 2026);
    assert.equal(sms.getUTCMonth(), 7);
    assert.equal(sms.getUTCDate(), 25);

    const iso = parseTimestamp("2026-10-01T10:00:00.000Z");
    assert.equal(iso.toISOString(), "2026-10-01T10:00:00.000Z");

    assert.throws(() => parseTimestamp("not-a-date"), /Unable to parse timestamp/);
  });

  it("classifies scam trajectory phases and sorts events ascending", () => {
    assert.equal(classifyPhase("Initial job offer on Telegram"), "CONTACT");
    assert.equal(classifyPhase("Small task completed ₹150 credited"), "TRUST");
    assert.equal(classifyPhase("Transferred ₹50,000 via UPI"), "PAYMENT");
    assert.equal(classifyPhase("Suspect blocked victim and deleted account"), "SEVERED");

    const sorted = normalizeTimeline([
      {
        caseId: "c1",
        evidenceId: "e1",
        rawTimestamp: "2026-09-10T12:00:00Z",
        description: "Transferred ₹50,000 via UPI",
        sourceType: "BANK_SMS",
      },
      {
        caseId: "c1",
        evidenceId: "e2",
        rawTimestamp: "08/09/26, 11:44 am",
        description: "Initial job offer on WhatsApp",
        sourceType: "WHATSAPP",
      },
    ]);
    assert.equal(sorted.length, 2);
    assert.equal(sorted[0].phase, "CONTACT");
    assert.equal(sorted[1].phase, "PAYMENT");
  });
});

describe("lib/validators", () => {
  it("normalizes Indian phone, UPI, IFSC, email, and domain", () => {
    assert.equal(normalisePhone("09876543210"), "+919876543210");
    assert.equal(normaliseUpi("Scam.Account@OKICICI "), "scam.account@okicici");
    assert.equal(normaliseIfsc("hdfc0001234"), "HDFC0001234");
    assert.equal(normaliseEmail("Test.User@Example.COM "), "test.user@example.com");
    assert.equal(normaliseDomain("https://www.Fake-Portal.IN/login"), "fake-portal.in");
  });
});

describe("lib/accessControl", () => {
  const delInvestigator = {
    id: "off-1",
    badgeNumber: "DL-101",
    name: "Inspector A",
    email: "a@del.gov.in",
    designation: "Inspector",
    role: "INVESTIGATOR",
    jurisdiction: "Delhi",
    unit: "Cyber Cell",
    status: "ACTIVE",
    departmentId: "dept-del",
  };

  const sysAdmin = {
    ...delInvestigator,
    id: "off-admin",
    badgeNumber: "SYS-001",
    role: "SYS_ADMIN",
  };

  const delCase = {
    id: "case-1",
    caseNumber: "CASE-DL-001",
    jurisdiction: "Delhi",
    departmentId: "dept-del",
  };

  const mumCase = {
    id: "case-2",
    caseNumber: "CASE-MH-001",
    jurisdiction: "Mumbai",
    departmentId: "dept-mh",
  };

  it("enforces role permissions and department boundaries", () => {
    assert.equal(hasPermission("INVESTIGATOR", "evidence:upload"), true);
    assert.equal(hasPermission("VIEWER", "evidence:upload"), false);
    assert.equal(canAccessDepartment(delInvestigator, "Delhi", "dept-del"), true);
    assert.equal(canAccessDepartment(delInvestigator, "Mumbai", "dept-mh"), false);
    assert.equal(canAccessCase(delInvestigator, delCase, "read:content").allowed, true);
    assert.equal(canAccessCase(delInvestigator, mumCase, "read:content").allowed, false);
    assert.equal(canAccessCase(sysAdmin, delCase, "read:content").allowed, false);
  });

  it("enforces officer management privilege ceilings", () => {
    const deptAdmin = { ...delInvestigator, role: "DEPT_ADMIN" };
    const delTarget = { id: "off-2", departmentId: "dept-del", role: "INVESTIGATOR" };
    const mhTarget = { id: "off-3", departmentId: "dept-mh", role: "INVESTIGATOR" };
    assert.equal(canManageOfficer(deptAdmin, delTarget, "INVESTIGATOR").allowed, true);
    assert.equal(canManageOfficer(deptAdmin, delTarget, "SYS_ADMIN").allowed, false);
    assert.equal(canManageOfficer(deptAdmin, mhTarget, "INVESTIGATOR").allowed, false);
  });
});
