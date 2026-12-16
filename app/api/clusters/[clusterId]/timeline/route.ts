// ─────────────────────────────────────────────────────────────────────────────
// app/api/clusters/[clusterId]/timeline/route.ts
// GET /api/clusters/:clusterId/timeline — combined chronological timeline
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { getClusterTimeline } from "@/services/clusterService";
import { requireAuth, withRlsSession } from "@/lib/apiAuth";
import { canAccessCaseAsync } from "@/lib/accessControl";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ clusterId: string }> }
) {
  return await withRlsSession(request, async () => {
  try {
    const authCheck = await requireAuth(request, ["syndicate:view", "syndicate:read", "timeline:view"]);
    if (authCheck.error) return authCheck.error;

    const { clusterId } = await params;
    const rawTimeline = await getClusterTimeline(clusterId, prisma);

    // Filter timeline events to authorized cases only
    const caseIds = Array.from(new Set(rawTimeline.map((e: any) => e.caseId).filter(Boolean)));
    const caseRecords = caseIds.length > 0
      ? await prisma.case.findMany({ where: { id: { in: caseIds } } })
      : [];
    const allowedSet = new Set<string>();
    for (const c of caseRecords) {
      const chk = await canAccessCaseAsync(authCheck.officer, c, "read:content");
      if (chk.allowed) allowedSet.add(c.id);
    }
    if (caseRecords.length > 0 && allowedSet.size === 0) {
      return Response.json(
        { error: "Access denied: no authorized cases in this cluster timeline." },
        { status: 403 }
      );
    }

    const timeline = rawTimeline.filter((e: any) => Boolean(e.caseId) && allowedSet.has(e.caseId));
    return Response.json({ timeline }, { status: 200 });
  } catch (err) {
    console.error("[GET /api/clusters/[clusterId]/timeline] Error:", err);
    return Response.json(
      { error: "Failed to fetch cluster timeline", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}
