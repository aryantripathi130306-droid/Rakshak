// ─────────────────────────────────────────────────────────────────────────────
// app/api/clusters/[clusterId]/route.ts
// GET /api/clusters/:clusterId — fetch full cluster details and comparison matrix
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { autoDetectClusters, getClusterComparison } from "@/services/clusterService";
import { requireAuth, withRlsSession } from "@/lib/apiAuth";
import { canAccessCaseAsync } from "@/lib/accessControl";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ clusterId: string }> }
) {
  return await withRlsSession(request, async () => {
  try {
    const authCheck = await requireAuth(request, ["syndicate:view", "syndicate:read", "case:view"]);
    if (authCheck.error) return authCheck.error;

    const { clusterId } = await params;
    const allClusters = await autoDetectClusters(prisma);
    const rawCluster = allClusters.find((c) => c.id === clusterId) || allClusters[0];
    const rawComparison = await getClusterComparison(clusterId, prisma);

    // Filter cluster cases to those the officer is authorized to access
    let cluster = rawCluster;
    if (rawCluster && Array.isArray(rawCluster.cases)) {
      const allowedCases = [];
      for (const c of rawCluster.cases) {
        const chk = await canAccessCaseAsync(authCheck.officer, c as any, "read:metadata");
        if (chk.allowed) allowedCases.push(c);
      }
      if (rawCluster.cases.length > 0 && allowedCases.length === 0) {
        return Response.json(
          { error: "Access denied: no authorized cases in this cluster." },
          { status: 403 }
        );
      }
      cluster = { ...rawCluster, cases: allowedCases };
    }

    let comparison = rawComparison;
    if (rawComparison && Array.isArray(rawComparison.cases)) {
      const allowedCompCases = [];
      for (const c of rawComparison.cases) {
        const chk = await canAccessCaseAsync(authCheck.officer, c as any, "read:metadata");
        if (chk.allowed) allowedCompCases.push(c);
      }
      comparison = { ...rawComparison, cases: allowedCompCases };
    }

    return Response.json({
      cluster,
      comparison,
    });
  } catch (err) {
    console.error("[GET /api/clusters/[clusterId]] Error:", err);
    return Response.json(
      { error: "Failed to fetch cluster details", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}
