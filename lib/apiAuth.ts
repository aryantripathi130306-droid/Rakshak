// ─────────────────────────────────────────────────────────────────────────────
// lib/apiAuth.ts
// Shared server-side authentication, RBAC permission, and tenancy helpers
// for Next.js App Router API handlers.
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { authenticateOfficer } from "@/services/authService";
import {
  hasPermission,
  canAccessCaseAsync,
  canAccessEvidenceAsync,
  type OfficerProfile,
} from "@/lib/accessControl";

export interface AuthSuccess {
  officer: OfficerProfile;
  token: string;
  error?: never;
}

export interface AuthFailure {
  error: Response;
  officer?: never;
  token?: never;
}

/**
 * Authenticates the request and optionally verifies that the officer holds
 * at least one of the specified permissions.
 */
export async function requireAuth(
  request: NextRequest,
  anyOfPermissions?: string[]
): Promise<AuthSuccess | AuthFailure> {
  const auth = await authenticateOfficer(request);
  if (!auth) {
    return {
      error: Response.json(
        { error: "Authentication required. Active session missing or expired." },
        { status: 401 }
      ),
    };
  }

  if (anyOfPermissions && anyOfPermissions.length > 0) {
    const allowed = anyOfPermissions.some((perm) => hasPermission(auth.officer.role, perm));
    if (!allowed) {
      return {
        error: Response.json(
          { error: `Access denied: requires one of [${anyOfPermissions.join(", ")}].` },
          { status: 403 }
        ),
      };
    }
  }

  return { officer: auth.officer, token: auth.token };
}

/**
 * Authenticates the request, resolves the Case (by UUID or caseNumber), and
 * enforces department tenancy & role-based case access.
 */
export async function requireCaseAccess(
  request: NextRequest,
  caseId: string,
  action: "read:metadata" | "read:content" | "write" | "workflow:approve" = "read:content",
  anyOfPermissions?: string[]
): Promise<
  | { officer: OfficerProfile; token: string; caseRecord: any; error?: never }
  | AuthFailure
> {
  const authResult = await requireAuth(request, anyOfPermissions);
  if (authResult.error) return authResult;

  if (!caseId || typeof caseId !== "string") {
    return { error: Response.json({ error: "Missing or invalid caseId" }, { status: 400 }) };
  }

  const caseRecord = await prisma.case.findFirst({
    where: { OR: [{ id: caseId }, { caseNumber: caseId }] },
  });

  if (!caseRecord) {
    return { error: Response.json({ error: `Case not found: ${caseId}` }, { status: 404 }) };
  }

  const accessCheck = await canAccessCaseAsync(authResult.officer, caseRecord, action);
  if (!accessCheck.allowed) {
    return {
      error: Response.json(
        { error: accessCheck.reason || "Access denied: unauthorized case access." },
        { status: 403 }
      ),
    };
  }

  return {
    officer: authResult.officer,
    token: authResult.token,
    caseRecord,
  };
}

/**
 * Authenticates the request, resolves the Evidence (by id, sha256Hash, or fileName),
 * and enforces department tenancy & role-based evidence access.
 */
export async function requireEvidenceAccess(
  request: NextRequest,
  evidenceId: string,
  action: "read:metadata" | "read:binary" | "verify" | "custody:transfer" = "read:metadata",
  anyOfPermissions?: string[]
): Promise<
  | { officer: OfficerProfile; token: string; evidence: any; error?: never }
  | AuthFailure
> {
  const authResult = await requireAuth(request, anyOfPermissions);
  if (authResult.error) return authResult;

  if (!evidenceId || typeof evidenceId !== "string") {
    return { error: Response.json({ error: "Missing or invalid evidence id" }, { status: 400 }) };
  }

  const evidence = await prisma.evidence.findFirst({
    where: { OR: [{ id: evidenceId }, { sha256Hash: evidenceId }, { fileName: evidenceId }] },
    include: {
      case: {
        select: {
          id: true,
          caseNumber: true,
          jurisdiction: true,
          departmentId: true,
          officerBadge: true,
        },
      },
    },
  });

  if (!evidence) {
    return { error: Response.json({ error: `Evidence not found: ${evidenceId}` }, { status: 404 }) };
  }

  const accessCheck = await canAccessEvidenceAsync(authResult.officer, evidence, action);
  if (!accessCheck.allowed) {
    return {
      error: Response.json(
        { error: accessCheck.reason || "Access denied: unauthorized evidence access." },
        { status: 403 }
      ),
    };
  }

  return {
    officer: authResult.officer,
    token: authResult.token,
    evidence,
  };
}
