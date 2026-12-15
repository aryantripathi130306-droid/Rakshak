// ─────────────────────────────────────────────────────────────────────────────
// app/api/facts/[id]/route.ts
// GET /api/facts/:id — Fetch candidate/reviewed fact, history & downstream links
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import { withRlsSession } from "@/lib/apiAuth";
import prisma from "@/lib/prisma";
import { authenticateOfficer } from "@/services/authService";
import {
  canAccessCaseAsync,
  canAccessDepartmentAsync,
  hasPermission,
} from "@/lib/accessControl";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return await withRlsSession(request, async () => {
  try {
    const { id } = await params;
    const auth = await authenticateOfficer(request);

    if (!auth || !auth.officer) {
      return Response.json(
        { error: "Authentication required. Active session missing or expired." },
        { status: 401 }
      );
    }

    if (auth.officer.status !== "ACTIVE") {
      return Response.json(
        { error: `Access denied: Officer account is ${auth.officer.status}.` },
        { status: 403 }
      );
    }

    if (
      !hasPermission(auth.officer.role, "evidence:view") &&
      !hasPermission(auth.officer.role, "evidence:read:metadata") &&
      !hasPermission(auth.officer.role, "case:view")
    ) {
      return Response.json(
        { error: "Access denied: Officer lacks evidence/fact viewing permission." },
        { status: 403 }
      );
    }

    const fact = await (prisma as any).extractedFact.findUnique({
      where: { id },
      include: {
        evidence: {
          include: {
            case: true,
          },
        },
        reviewHistory: {
          orderBy: { timestamp: "desc" },
        },
      },
    });

    if (!fact) {
      return Response.json({ error: `Fact record not found: ${id}` }, { status: 404 });
    }

    const caseObj = fact.evidence?.case;
    if (!caseObj) {
      return Response.json(
        { error: "Access denied: Fact has no associated authorized case." },
        { status: 403 }
      );
    }

    const caseAccess = await canAccessCaseAsync(auth.officer, caseObj, "read:metadata");
    if (!caseAccess.allowed) {
      return Response.json(
        { error: caseAccess.reason || "Access denied: Target evidence belongs to another jurisdiction without an active access grant." },
        { status: 403 }
      );
    }

    const deptAllowed = await canAccessDepartmentAsync(
      auth.officer,
      caseObj.jurisdiction,
      caseObj.departmentId,
      { targetCaseId: caseObj.id },
      prisma
    );
    if (!deptAllowed) {
      return Response.json(
        { error: "Access denied: Target evidence belongs to another jurisdiction without an active access grant." },
        { status: 403 }
      );
    }

    // Check downstream references: EntityLinks, TimelineEvents, DossierClaims
    const caseId = fact.caseId;
    const normVal = fact.normalizedValue;

    const downstreamLinks = await (prisma as any).entityLink.findMany({
      where: {
        OR: [{ sourceCaseId: caseId }, { targetCaseId: caseId }],
        normalizedValue: normVal,
      },
    });

    const downstreamClaims = await (prisma as any).dossierClaim.findMany({
      where: {
        sourceRecordId: fact.id,
      },
    });

    return Response.json(
      {
        success: true,
        fact: {
          id: fact.id,
          artifactId: fact.artifactId,
          evidenceId: fact.evidenceId,
          caseId: fact.caseId,
          entityType: fact.entityType,
          rawValue: fact.rawValue,
          normalizedValue: fact.normalizedValue,
          acceptedValue: fact.acceptedValue,
          originalValue: fact.originalValue,
          confidence: fact.confidence,
          sourceHash: fact.sourceHash,
          pageNumber: fact.pageNumber,
          charOffset: fact.charOffset,
          extractionRule: fact.extractionRule,
          ruleVersion: fact.ruleVersion,
          reviewStatus: fact.reviewStatus,
          verificationStatus: fact.verificationStatus,
          limitations: fact.limitations,
          reviewedById: fact.reviewedById,
          reviewedAt: fact.reviewedAt,
          reviewRationale: fact.reviewRationale,
          boundingBox: fact.boundingBox ? JSON.parse(fact.boundingBox) : null,
        },
        reviewHistory: fact.reviewHistory || [],
        downstreamReferences: {
          entityLinksCount: downstreamLinks.length,
          entityLinks: downstreamLinks,
          dossierClaimsCount: downstreamClaims.length,
          dossierClaims: downstreamClaims,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[GET /api/facts/[id]] Error:", err);
    return Response.json(
      { error: "Failed to fetch fact details", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}
