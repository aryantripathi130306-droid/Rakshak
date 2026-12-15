// ─────────────────────────────────────────────────────────────────────────────
// app/api/cases/[caseId]/communications/route.ts
// GET /api/cases/:caseId/communications
//
// Fetches transcriptions and chat translations for evidence in this case.
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { requireCaseAccess, withRlsSession } from "@/lib/apiAuth";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  return await withRlsSession(request, async () => {
  try {
    const { caseId } = await params;

    const authCheck = await requireCaseAccess(request, caseId, "read:content");
    if (authCheck.error) return authCheck.error;
    const { caseRecord } = authCheck;

    // Query DB transcriptions and translations
    const evidenceWithComms = await prisma.evidence.findMany({
      where: { caseId: caseRecord.id },
      include: {
        transcriptions: true,
        chatTranslations: true,
        facts: true,
      },
    });

    const transcriptions = [];
    const chatTranslations = [];

    for (const ev of evidenceWithComms) {
      for (const t of ev.transcriptions) {
        let segments = [];
        try {
          segments = JSON.parse(t.segments);
        } catch {}
        transcriptions.push({
          id: t.id,
          evidenceId: ev.id,
          fileName: ev.fileName,
          fileType: ev.fileType,
          sha256Hash: ev.sha256Hash,
          originalLanguage: t.originalLanguage,
          targetLanguage: t.targetLanguage,
          speakerCount: t.speakerCount,
          transcriptionMethod: t.transcriptionMethod,
          confidence: t.confidence,
          segments,
          extractedEntities: ev.facts.map((f: typeof ev.facts[number]) => ({
            type: f.entityType,
            value: f.normalizedValue,
            confidence: f.confidence,
            evidenceId: f.evidenceId,
          })),
        });
      }

      for (const ct of ev.chatTranslations) {
        let messages = [];
        try {
          messages = JSON.parse(ct.messages);
        } catch {}
        chatTranslations.push({
          id: ct.id,
          evidenceId: ev.id,
          fileName: ev.fileName,
          fileType: ev.fileType,
          sha256Hash: ev.sha256Hash,
          originalLanguage: ct.originalLanguage,
          translationMethod: ct.translationMethod,
          messages,
          extractedEntities: ev.facts.map((f: typeof ev.facts[number]) => ({
            type: f.entityType,
            value: f.normalizedValue,
            confidence: f.confidence,
            evidenceId: f.evidenceId,
          })),
        });
      }
    }

    return Response.json({
      caseId: caseRecord.caseNumber,
      transcriptions,
      chatTranslations,
    });
  } catch (err) {
    console.error("[GET /api/cases/[caseId]/communications] Error:", err);
    return Response.json(
      { error: "Failed to fetch communications.", details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }

  });
}
