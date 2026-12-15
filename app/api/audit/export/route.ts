// ─────────────────────────────────────────────────────────────────────────────
// app/api/audit/export/route.ts
// GET /api/audit/export — Secure audit log export (CSV or JSON) with CSV formula-injection defense
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import { withRlsSession } from "@/lib/apiAuth";
import prisma from "@/lib/prisma";
import { authenticateOfficer, hasPermission, logAuditEvent } from "@/services/authService";

export const runtime = "nodejs";

function sanitizeCsvCell(value: any): string {
  if (value == null) return "";
  let str = String(value);
  // CSV Formula Injection Defense: If cell starts with '=', '+', '-', '@', '\t', '\r', prefix with single-quote
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  // Escape double quotes
  str = str.replace(/"/g, '""');
  return `"${str}"`;
}

function buildScopedAuditWhere(
  officer: any,
  moduleFilter: unknown,
  actionFilter: unknown,
  userFilter: unknown
) {
  const andClauses: any[] = [];
  if (typeof moduleFilter === "string" && moduleFilter && moduleFilter !== "All Modules") {
    andClauses.push({ module: moduleFilter });
  }
  if (typeof actionFilter === "string" && actionFilter && actionFilter !== "All Actions") {
    andClauses.push({ action: actionFilter });
  }
  if (!["SYS_ADMIN", "AUDITOR", "ADMIN"].includes(officer.role)) {
    if (officer.departmentId) {
      andClauses.push({
        OR: [
          { officer: { departmentId: officer.departmentId } },
          { officerId: officer.id },
        ],
      });
    } else if (officer.jurisdiction) {
      andClauses.push({
        OR: [
          { officer: { jurisdiction: { contains: officer.jurisdiction } } },
          { officerId: officer.id },
        ],
      });
    } else {
      andClauses.push({ officerId: officer.id });
    }
  }
  if (typeof userFilter === "string" && userFilter && userFilter !== "All Users") {
    andClauses.push({
      OR: [
        { officerName: { contains: userFilter } },
        { officerBadge: { contains: userFilter } },
      ],
    });
  }
  return andClauses.length > 0 ? { AND: andClauses } : {};
}

export async function GET(request: NextRequest) {
  return await withRlsSession(request, async () => {
  try {
    const auth = await authenticateOfficer(request);
    if (!auth) {
      return Response.json({ error: "Authentication required to export audit logs." }, { status: 401 });
    }
    if (!hasPermission(auth.officer.role, "audit:export")) {
      return Response.json(
        { error: "Access denied: requires audit:export permission" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "CSV").toUpperCase();
    if (!["CSV", "JSON"].includes(format)) {
      return Response.json({ error: "Invalid format: must be CSV or JSON." }, { status: 400 });
    }
    const where = buildScopedAuditWhere(
      auth.officer,
      searchParams.get("module"),
      searchParams.get("action"),
      searchParams.get("user")
    );

    const p = prisma as any;
    const events = await p.auditLog.findMany({
      where,
      orderBy: { timestamp: "desc" },
      take: 1000,
    });

    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      null;
    await logAuditEvent({
      officerId: auth.officer.id,
      officerName: auth.officer.name,
      officerBadge: auth.officer.badgeNumber,
      action: "EXPORT_AUDIT",
      module: "Audit",
      targetType: "AuditLog",
      targetId: "ALL",
      details: `Exported ${events.length} audit records in ${format} format`,
      result: "SUCCESS",
      ipAddress,
    });

    if (format === "JSON") {
      return new Response(JSON.stringify(events, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="Rakshak_Audit_Logs_${new Date().toISOString().slice(0, 10)}.json"`,
        },
      });
    }

    // Generate CSV
    const headers = [
      "Event ID",
      "Timestamp UTC",
      "Officer Name",
      "Badge",
      "Action",
      "Module",
      "Target Type",
      "Target ID",
      "Details",
      "Result",
      "IP Address",
    ];

    const rows = events.map((ev: any) => [
      sanitizeCsvCell(ev.id),
      sanitizeCsvCell(ev.timestamp?.toISOString ? ev.timestamp.toISOString() : ev.timestamp),
      sanitizeCsvCell(ev.officerName),
      sanitizeCsvCell(ev.officerBadge || ""),
      sanitizeCsvCell(ev.action),
      sanitizeCsvCell(ev.module),
      sanitizeCsvCell(ev.targetType || ""),
      sanitizeCsvCell(ev.targetId || ""),
      sanitizeCsvCell(ev.details),
      sanitizeCsvCell(ev.result),
      sanitizeCsvCell(ev.ipAddress || ""),
    ]);

    const csvContent = [headers.join(","), ...rows.map((r: string[]) => r.join(","))].join("\r\n");

    return new Response(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="Rakshak_Audit_Logs_${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (err) {
    console.error("[GET /api/audit/export] Error:", err);
    return Response.json(
      { error: "Audit export failed", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}

export async function POST(request: NextRequest) {
  return await withRlsSession(request, async () => {
  try {
    const auth = await authenticateOfficer(request);
    if (!auth) {
      return Response.json({ error: "Authentication required to export audit logs." }, { status: 401 });
    }
    if (!hasPermission(auth.officer.role, "audit:export")) {
      return Response.json(
        { error: "Access denied: requires audit:export permission" },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const format = (typeof body.format === "string" ? body.format : "CSV").toUpperCase();
    if (!["CSV", "JSON"].includes(format)) {
      return Response.json({ error: "Invalid format: must be CSV or JSON." }, { status: 400 });
    }
    const where = buildScopedAuditWhere(auth.officer, body.module, body.action, body.user);

    const p = prisma as any;
    const events = await p.auditLog.findMany({
      where,
      orderBy: { timestamp: "desc" },
      take: 1000,
    });

    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      null;
    await logAuditEvent({
      officerId: auth.officer.id,
      officerName: auth.officer.name,
      officerBadge: auth.officer.badgeNumber,
      action: "EXPORT_AUDIT",
      module: "Audit",
      targetType: "AuditLog",
      targetId: "ALL",
      details: `Exported ${events.length} audit records in ${format} format`,
      result: "SUCCESS",
      ipAddress,
    });

    if (format === "JSON") {
      return new Response(JSON.stringify(events, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="Rakshak_Audit_Logs_${new Date().toISOString().slice(0, 10)}.json"`,
        },
      });
    }

    // Generate CSV
    const headers = [
      "Event ID",
      "Timestamp UTC",
      "Officer Name",
      "Badge",
      "Action",
      "Module",
      "Target Type",
      "Target ID",
      "Details",
      "Result",
      "IP Address",
    ];

    const rows = events.map((ev: any) => [
      sanitizeCsvCell(ev.id),
      sanitizeCsvCell(ev.timestamp?.toISOString ? ev.timestamp.toISOString() : ev.timestamp),
      sanitizeCsvCell(ev.officerName),
      sanitizeCsvCell(ev.officerBadge || ""),
      sanitizeCsvCell(ev.action),
      sanitizeCsvCell(ev.module),
      sanitizeCsvCell(ev.targetType || ""),
      sanitizeCsvCell(ev.targetId || ""),
      sanitizeCsvCell(ev.details),
      sanitizeCsvCell(ev.result),
      sanitizeCsvCell(ev.ipAddress || ""),
    ]);

    const csvContent = [headers.join(","), ...rows.map((r: string[]) => r.join(","))].join("\r\n");

    return new Response(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="Rakshak_Audit_Logs_${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (err) {
    console.error("[POST /api/audit/export] Error:", err);
    return Response.json(
      { error: "Audit export failed", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}

