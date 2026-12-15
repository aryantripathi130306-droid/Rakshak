// ─────────────────────────────────────────────────────────────────────────────
// app/api/audit/route.ts
// GET /api/audit — Centralized audit log query with filters & pagination
// Prohibits POST, PUT, DELETE to guarantee append-only audit trail immutability
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import { withRlsSession } from "@/lib/apiAuth";
import prisma from "@/lib/prisma";
import { authenticateOfficer, hasPermission } from "@/services/authService";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return await withRlsSession(request, async () => {
  try {
    const auth = await authenticateOfficer(request);
    if (!auth) {
      return Response.json(
        { error: "Authentication required to access audit logs." },
        { status: 401 }
      );
    }
    if (!hasPermission(auth.officer.role, "audit:view") && !hasPermission(auth.officer.role, "audit:read")) {
      return Response.json(
        { error: "Access denied: requires audit:view or audit:read permission" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const moduleFilter = searchParams.get("module");
    const actionFilter = searchParams.get("action");
    const userFilter = searchParams.get("user");
    const statusFilter = searchParams.get("status");
    const resourceFilter = searchParams.get("resource") || searchParams.get("resourceType");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (moduleFilter && moduleFilter !== "All Modules") {
      where.module = moduleFilter;
    }
    if (actionFilter && actionFilter !== "All Actions") {
      where.action = actionFilter;
    }
    if (statusFilter && statusFilter !== "All") {
      where.result = statusFilter.toUpperCase();
    }
    if (resourceFilter && resourceFilter !== "All") {
      where.targetType = resourceFilter;
    }
    const andClauses: any[] = [];
    // Department tenancy scoping for non-platform-wide audit viewers (e.g. DEPT_ADMIN, SUPERVISOR)
    if (!["SYS_ADMIN", "AUDITOR", "ADMIN"].includes(auth.officer.role)) {
      if (auth.officer.departmentId) {
        andClauses.push({
          OR: [
            { officer: { departmentId: auth.officer.departmentId } },
            { officerId: auth.officer.id },
          ],
        });
      } else if (auth.officer.jurisdiction) {
        andClauses.push({
          OR: [
            { officer: { jurisdiction: { contains: auth.officer.jurisdiction } } },
            { officerId: auth.officer.id },
          ],
        });
      } else {
        andClauses.push({ officerId: auth.officer.id });
      }
    }
    if (userFilter && userFilter !== "All Users") {
      andClauses.push({
        OR: [
          { officerName: { contains: userFilter } },
          { officerBadge: { contains: userFilter } },
        ],
      });
    }
    if (q) {
      andClauses.push({
        OR: [
          { details: { contains: q } },
          { officerName: { contains: q } },
          { officerBadge: { contains: q } },
          { targetId: { contains: q } },
          { ipAddress: { contains: q } },
          { action: { contains: q } },
          { module: { contains: q } },
        ],
      });
    }
    if (andClauses.length > 0) {
      where.AND = andClauses;
    }
    if (startDate || endDate) {
      where.timestamp = {};
      if (startDate) {
        const d = new Date(startDate);
        if (isNaN(d.getTime())) {
          return Response.json({ error: "Invalid startDate parameter" }, { status: 400 });
        }
        where.timestamp.gte = d;
      }
      if (endDate) {
        const d = new Date(endDate);
        if (isNaN(d.getTime())) {
          return Response.json({ error: "Invalid endDate parameter" }, { status: 400 });
        }
        where.timestamp.lte = d;
      }
    }

    const p = prisma as any;
    const [total, events] = await Promise.all([
      p.auditLog.count({ where }),
      p.auditLog.findMany({
        where,
        orderBy: { timestamp: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return Response.json(
      {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        events,
        logs: events,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[GET /api/audit] Error:", err);
    return Response.json(
      { error: "Failed to retrieve audit log", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}

// ─── Immutability Enforcements ───────────────────────────────────────────────

export async function POST() {
  return Response.json(
    { error: "Audit records are immutable and cannot be created manually via API." },
    { status: 405 }
  );
}

export async function PUT() {
  return Response.json(
    { error: "Audit records are immutable and cannot be modified." },
    { status: 405 }
  );
}

export async function PATCH() {
  return Response.json(
    { error: "Audit records are immutable and cannot be modified." },
    { status: 405 }
  );
}

export async function DELETE() {
  return Response.json(
    { error: "Audit records are immutable and cannot be deleted." },
    { status: 405 }
  );
}
