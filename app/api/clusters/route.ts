// ─────────────────────────────────────────────────────────────────────────────
// app/api/clusters/route.ts
// GET /api/clusters — list all clusters with member cases
// POST /api/clusters — create or merge cluster
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import { withRlsSession } from "@/lib/apiAuth";
import prisma from "@/lib/prisma";
import { authenticateOfficer } from "@/services/authService";
import { canAccessCaseAsync, hasPermission } from "@/lib/accessControl";
import { autoDetectClusters } from "@/services/clusterService";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return await withRlsSession(request, async () => {
  try {
    const authResult = await authenticateOfficer(request);
    if (!authResult) {
      return Response.json({ error: "Unauthorized: Active session required." }, { status: 401 });
    }
    const { officer } = authResult;
    if (!hasPermission(officer.role, "syndicate:view") && !hasPermission(officer.role, "syndicate:read")) {
      return Response.json({ error: "Forbidden: Officer lacks syndicate viewing authority." }, { status: 403 });
    }

    const clusters = await autoDetectClusters(prisma);
    const allCaseIds = Array.from(
      new Set(clusters.flatMap((cl) => (cl.cases || []).map((c) => c.id)))
    );
    const dbCases =
      allCaseIds.length > 0
        ? await (prisma as any).case.findMany({
            where: { id: { in: allCaseIds } },
            select: { id: true, departmentId: true, officerBadge: true },
          })
        : [];
    const caseLookup = new Map<string, any>(dbCases.map((c: any) => [c.id, c]));

    const scopedClusters = [];
    for (const cl of clusters) {
      const allowedCases = [];
      for (const c of cl.cases || []) {
        const fullCase = caseLookup.get(c.id) || { id: c.id, departmentId: null };
        const auth = await canAccessCaseAsync(officer, fullCase, "read:metadata");
        if (auth.allowed) allowedCases.push(c);
      }
      if (allowedCases.length > 0) {
        scopedClusters.push({ ...cl, cases: allowedCases });
      }
    }

    return Response.json({ clusters: scopedClusters }, { status: 200 });
  } catch (err) {
    console.error("[GET /api/clusters] Error:", err);
    return Response.json(
      { error: "Failed to fetch clusters", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}

export async function POST(request: NextRequest) {
  return await withRlsSession(request, async () => {
  try {
    const authResult = await authenticateOfficer(request);
    if (!authResult) {
      return Response.json({ error: "Unauthorized: Active session required." }, { status: 401 });
    }
    const { officer } = authResult;
    if (officer.status !== "ACTIVE") {
      return Response.json(
        { error: `Forbidden: Officer account is ${officer.status}.` },
        { status: 403 }
      );
    }
    if (!hasPermission(officer.role, "case:edit") && !hasPermission(officer.role, "case:write")) {
      return Response.json(
        { error: "Forbidden: Officer lacks authority to create case clusters." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawName = typeof body.name === "string" ? body.name.trim() : "";
    const rawTheme = typeof body.theme === "string" ? body.theme.trim() : "Task_Scam";
    const rawNotes = typeof body.notes === "string" ? body.notes.trim() : "";
    const rawCaseIds = Array.isArray(body.caseIds) ? body.caseIds : null;

    if (!rawName || rawName.length > 200 || !rawCaseIds || rawCaseIds.length === 0) {
      return Response.json(
        { error: "Missing or invalid required fields: name (1-200 chars) and non-empty caseIds array" },
        { status: 400 }
      );
    }

    const uniqueCaseIds: string[] = Array.from(
      new Set(
        rawCaseIds
          .filter((cid: unknown): cid is string => typeof cid === "string" && cid.trim().length > 0)
          .map((cid: string) => cid.trim())
      )
    );
    if (uniqueCaseIds.length === 0 || uniqueCaseIds.length > 50) {
      return Response.json(
        { error: "Invalid caseIds: must contain 1 to 50 valid case IDs." },
        { status: 400 }
      );
    }

    const cases = await prisma.case.findMany({
      where: { id: { in: uniqueCaseIds } },
    });
    if (cases.length !== uniqueCaseIds.length) {
      return Response.json(
        { error: "One or more specified cases were not found." },
        { status: 404 }
      );
    }

    for (const c of cases) {
      const accessCheck = await canAccessCaseAsync(officer, c, "write");
      if (!accessCheck.allowed) {
        return Response.json(
          { error: accessCheck.reason || `Access denied for case ${c.caseNumber || c.id}.` },
          { status: 403 }
        );
      }
    }

    const cluster = await prisma.$transaction(async (tx) => {
      return tx.caseCluster.create({
        data: {
          name: rawName,
          theme: rawTheme || "Task_Scam",
          status: "ACTIVE",
          confidence: "CONFIRMED",
          notes: rawNotes,
          memberships: {
            create: uniqueCaseIds.map((cid: string) => ({
              caseId: cid,
              reason: `Manual cluster linkage by ${officer.name} (${officer.badgeNumber})`,
            })),
          },
        },
        include: {
          memberships: {
            include: {
              case: true,
            },
          },
        },
      });
    });

    return Response.json({ cluster }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/clusters] Error:", err);
    return Response.json(
      { error: "Failed to create cluster", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}
