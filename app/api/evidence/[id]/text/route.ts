// ─────────────────────────────────────────────────────────────────────────────
// app/api/evidence/[id]/text/route.ts
// GET /api/evidence/:id/text
//
// Returns extracted text content from evidence for safe display in the viewer.
// For text-based files (TXT, CSV, EML, JSON), returns UTF-8 text.
// For binary files, returns Latin-1 string extraction (best-effort).
// Never executes uploaded code or HTML.
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import path from "path";
import fs from "fs/promises";
import prisma from "@/lib/prisma";
import { bufferToText } from "@/services/extractionService";
import { performForensicTextExtraction } from "@/services/ocrService";
import { requireEvidenceAccess, withRlsSession } from "@/lib/apiAuth";

export const runtime = "nodejs";

const MAX_TEXT_LENGTH = 500_000; // 500KB text limit for browser rendering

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

    // Determine if this file type has meaningful text content
    const mimeType = evidence.mimeType || "application/octet-stream";
    const isTextBased =
      mimeType.startsWith("text/") ||
      mimeType === "application/json" ||
      mimeType === "message/rfc822" ||
      evidence.fileName.endsWith(".eml") ||
      evidence.fileName.endsWith(".txt") ||
      evidence.fileName.endsWith(".csv") ||
      evidence.fileName.endsWith(".log") ||
      evidence.fileName.endsWith(".md");

    const isImage = mimeType.startsWith("image/");
    const isPDF = mimeType === "application/pdf";
    const isAudio = mimeType.startsWith("audio/");
    const isVideo = mimeType.startsWith("video/");

    // Read file from cold storage
    const baseStorageDir = process.env.EVIDENCE_STORAGE_PATH || path.join(process.cwd(), "uploads", "raw");
    const storagePath = path.join(baseStorageDir, `${evidence.sha256Hash}.bin`);
    let fileBuffer: Buffer;
    try {
      fileBuffer = await fs.readFile(storagePath);
    } catch {
      return Response.json(
        {
          available: false,
          reason: "FILE_NOT_FOUND",
          message: "Original evidence file not found in cold storage.",
          evidenceId: evidence.id,
          contentType: "none",
        },
        { status: 200 }
      );
    }

    if (isTextBased) {
      const text = bufferToText(fileBuffer, mimeType, evidence.fileName);
      const truncated = text.length > MAX_TEXT_LENGTH;
      const displayText = truncated ? text.substring(0, MAX_TEXT_LENGTH) : text;
      const lines = displayText.split(/\r?\n/);

      return Response.json(
        {
          available: true,
          contentType: "text",
          text: displayText,
          lineCount: lines.length,
          totalCharacters: text.length,
          truncated,
          mimeType,
          evidenceId: evidence.id,
          ocrPerformed: false,
        },
        { status: 200 }
      );
    }

    if (isImage || isPDF) {
      const ocrResult = await performForensicTextExtraction(
        fileBuffer,
        evidence.id,
        evidence.sha256Hash,
        evidence.mimeType,
        evidence.fileName
      );

      const truncated = ocrResult.rawText.length > MAX_TEXT_LENGTH;
      const displayText = truncated ? ocrResult.rawText.substring(0, MAX_TEXT_LENGTH) : ocrResult.rawText;
      const lines = displayText.length > 0 ? displayText.split(/\r?\n/) : [];

      return Response.json(
        {
          available: true,
          contentType: isImage ? "image" : "pdf",
          previewUrl: `/api/evidence/${evidence.id}/download?preview=1`,
          mimeType,
          evidenceId: evidence.id,
          text: displayText,
          lineCount: lines.length,
          totalCharacters: ocrResult.charCount,
          truncated,
          ocrPerformed: true,
          ocrEngine: ocrResult.engine,
          ocrConfidence: ocrResult.confidence,
          ocrStatus: ocrResult.status,
          ocrWords: ocrResult.words || [],
          ocrProcessingTimeMs: ocrResult.processingTimeMs,
          ocrNote:
            ocrResult.status === "EMPTY"
              ? "OCR processed: No readable text characters recognized."
              : ocrResult.status === "FAILED"
              ? `OCR failed: ${ocrResult.error}`
              : `Extracted via ${ocrResult.engine} (${ocrResult.confidence}% confidence, ${ocrResult.processingTimeMs}ms)`,
        },
        { status: 200 }
      );
    }

    if (isAudio) {
      return Response.json(
        {
          available: true,
          contentType: "audio",
          previewUrl: `/api/evidence/${evidence.id}/download?preview=1`,
          mimeType,
          evidenceId: evidence.id,
        },
        { status: 200 }
      );
    }

    if (isVideo) {
      return Response.json(
        {
          available: true,
          contentType: "video",
          previewUrl: `/api/evidence/${evidence.id}/download?preview=1`,
          mimeType,
          evidenceId: evidence.id,
        },
        { status: 200 }
      );
    }

    // Attempt best-effort text extraction for unknown binary
    const text = bufferToText(fileBuffer, mimeType, evidence.fileName);
    const hasReadableContent = /[\x20-\x7E]{20,}/.test(text);

    if (hasReadableContent) {
      const truncated = text.length > MAX_TEXT_LENGTH;
      const displayText = truncated ? text.substring(0, MAX_TEXT_LENGTH) : text;
      return Response.json(
        {
          available: true,
          contentType: "text",
          text: displayText,
          lineCount: displayText.split(/\r?\n/).length,
          totalCharacters: text.length,
          truncated,
          mimeType,
          evidenceId: evidence.id,
          note: "Best-effort text extraction from binary file. Content may be incomplete.",
          ocrPerformed: false,
        },
        { status: 200 }
      );
    }

    return Response.json(
      {
        available: false,
        reason: "UNSUPPORTED_FORMAT",
        message: `Text extraction is not available for this file type (${mimeType}). Use the download action to access the original file.`,
        contentType: "binary",
        mimeType,
        evidenceId: evidence.id,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[GET /api/evidence/[id]/text] Error:", err);
    return Response.json(
      {
        error: "Failed to extract text content.",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }

  });
}
