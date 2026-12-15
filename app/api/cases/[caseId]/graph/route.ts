// ─────────────────────────────────────────────────────────────────────────────
// app/api/cases/[caseId]/graph/route.ts
// GET /api/cases/:caseId/graph
//
// Returns the full React-Flow-compatible syndicate graph payload for a case.
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { resolveGraphIntelligence } from "@/services/graphService";
import { requireCaseAccess, withRlsSession } from "@/lib/apiAuth";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  return await withRlsSession(request, async () => {
  try {
    const { caseId } = await params;

    const authCheck = await requireCaseAccess(request, caseId, "read:content", [
      "syndicate:view",
      "syndicate:read",
    ]);
    if (authCheck.error) return authCheck.error;
    const { caseRecord } = authCheck;

    const graphPayload = await resolveGraphIntelligence(caseRecord.id, prisma, undefined, authCheck.officer);

    return Response.json(graphPayload, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "X-Rakshak-Pipeline": "graph-resolver-v1",
      },
    });
  } catch (err) {
    console.error("[GET /api/cases/[caseId]/graph] Error:", err);
    return Response.json(
      {
        error: "Graph resolution failed.",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }

  });
}
