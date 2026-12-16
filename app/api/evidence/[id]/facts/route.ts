// ─────────────────────────────────────────────────────────────────────────────
// app/api/evidence/[id]/facts/route.ts
// GET /api/evidence/:id/facts — List candidate & reviewed facts for evidence exhibit
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { requireEvidenceAccess, withRlsSession } from "@/lib/apiAuth";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return await withRlsSession(request, async () => {
  try {
    const { id } = await params;
    const authCheck = await requireEvidenceAccess(request, id, "read:metadata");
    if (authCheck.error) return authCheck.error;
    const evidence = authCheck.evidence;

    const facts = await (prisma as any).extractedFact.findMany({
      where: { evidenceId: evidence.id },
      include: {
        reviewHistory: {
          orderBy: { timestamp: "desc" },
        },
      },
      orderBy: { extractedAt: "asc" },
    });

    return Response.json(
      {
        success: true,
        evidenceId: evidence.id,
        caseId: evidence.caseId,
        factsCount: facts.length,
        facts: facts.map((f: any) => ({
          id: f.id,
          artifactId: f.artifactId,
          evidenceId: f.evidenceId,
          caseId: f.caseId,
          entityType: f.entityType,
          rawValue: f.rawValue,
          normalizedValue: f.normalizedValue,
          acceptedValue: f.acceptedValue,
          originalValue: f.originalValue,
          confidence: f.confidence,
          sourceHash: f.sourceHash,
          pageNumber: f.pageNumber,
          charOffset: f.charOffset,
          extractionRule: f.extractionRule,
          ruleVersion: f.ruleVersion,
          reviewStatus: f.reviewStatus,
          verificationStatus: f.verificationStatus,
          limitations: f.limitations,
          reviewedById: f.reviewedById,
          reviewedAt: f.reviewedAt,
          reviewRationale: f.reviewRationale,
          boundingBox: f.boundingBox ? JSON.parse(f.boundingBox) : null,
          historyCount: f.reviewHistory?.length || 0,
        })),
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[GET /api/evidence/[id]/facts] Error:", err);
    return Response.json(
      { error: "Failed to fetch candidate facts", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}
