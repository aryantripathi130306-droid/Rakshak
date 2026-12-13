import fs from "node:fs";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

for (const f of [".env", ".env.local"]) {
  if (fs.existsSync(f)) {
    for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
      const t = l.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i > 0) {
        let v = t.slice(i + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        process.env[t.slice(0, i).trim()] = v;
      }
    }
  }
}

const { default: prisma } = await import("../lib/prisma.ts");
const cmd = process.argv[2];

if (cmd === "create") {
  const pass = "E2E_" + crypto.randomBytes(8).toString("hex") + "!";
  const hash = await bcrypt.hash(pass, 10);
  const dept = await prisma.department.findFirst({ where: { jurisdiction: { contains: "Delhi" } } });
  const off = await prisma.officer.upsert({
    where: { badgeNumber: "P2-E2E-SUP" },
    update: { passwordHash: hash, status: "ACTIVE", role: "SUPERVISOR", departmentId: dept?.id || null },
    create: {
      badgeNumber: "P2-E2E-SUP",
      name: "E2E Test Supervisor",
      email: "p2.e2e.sup@test.rakshak.local",
      passwordHash: hash,
      designation: "ACP",
      role: "SUPERVISOR",
      jurisdiction: dept?.jurisdiction || "Delhi NCR",
      departmentId: dept?.id || null,
      status: "ACTIVE",
    },
  });
  console.log("EPHEMERAL_CRED:", off.badgeNumber, pass);
} else if (cmd === "cleanup") {
  const off = await prisma.officer.findUnique({ where: { badgeNumber: "P2-E2E-SUP" } });
  if (off) {
    await prisma.officerSession.deleteMany({ where: { officerId: off.id } });
    await prisma.officer.delete({ where: { id: off.id } });
  }
  console.log("CLEANED_UP_E2E_OFFICER");
}

await prisma.$disconnect();
