// ─────────────────────────────────────────────────────────────────────────────
// app/api/reports/analytics/route.ts
// GET /api/reports/analytics — Aggregate metrics, donut breakdowns, and activity trends
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import { withRlsSession } from "@/lib/apiAuth";
import prisma from "@/lib/prisma";
import { authenticateOfficer, hasPermission } from "@/services/authService";
import { getDepartmentScopeFilter } from "@/lib/accessControl";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return await withRlsSession(request, async () => {
  try {
    const auth = await authenticateOfficer(request);
    if (!auth) {
      return Response.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!hasPermission(auth.officer.role, "reports:view")) {
      return Response.json({ error: "Access denied: requires reports:view permission" }, { status: 403 });
    }

    const p = prisma as any;
    const deptFilter = getDepartmentScopeFilter(auth.officer);
    const hasDeptScope = Object.keys(deptFilter).length > 0;
    const caseWhere: any = hasDeptScope ? deptFilter : {};
    const evidenceWhere: any = hasDeptScope ? { case: deptFilter } : {};
    const entityWhere: any = hasDeptScope ? { case: deptFilter } : {};
    const auditWhere: any = hasDeptScope
      ? auth.officer.departmentId
        ? { OR: [{ officer: { departmentId: auth.officer.departmentId } }, { officerId: auth.officer.id }] }
        : { officerId: auth.officer.id }
      : {};

    const [
      caseCount,
      evidenceCount,
      entityCount,
      reportCount,
      auditCount,
      cases,
      evidenceItems,
      entities,
    ] = await Promise.all([
      p.case.count({ where: caseWhere }),
      p.evidence.count({ where: evidenceWhere }),
      p.caseEntity.count({ where: entityWhere }),
      p.generatedReport.count({
        where: hasDeptScope ? { generatedBy: auth.officer.name } : {},
      }),
      p.auditLog.count({ where: auditWhere }),
      p.case.findMany({ where: caseWhere, select: { status: true } }),
      p.evidence.findMany({ where: evidenceWhere, select: { evidenceCategory: true } }),
      p.caseEntity.findMany({
        where: entityWhere,
        select: { entityType: true, rawValue: true, normalizedValue: true, caseId: true },
      }),
    ]);

    // 1. Cases by Status breakdown (strictly DB-derived, zero fake fallbacks)
    const statusMap: Record<string, number> = {};
    cases.forEach((c: any) => {
      const st = c.status || "OPEN";
      statusMap[st] = (statusMap[st] || 0) + 1;
    });
    const casesTotal = Math.max(1, cases.length);
    const casesByStatus = [
      { label: "Active", count: statusMap["OPEN"] || 0, pct: cases.length ? Math.round(((statusMap["OPEN"] || 0) / casesTotal) * 100) : 0, color: "#38bdf8" },
      { label: "Investigation", count: statusMap["UNDER_INQUIRY"] || 0, pct: cases.length ? Math.round(((statusMap["UNDER_INQUIRY"] || 0) / casesTotal) * 100) : 0, color: "#818cf8" },
      { label: "Chargesheet", count: statusMap["CHARGESHEETED"] || 0, pct: cases.length ? Math.round(((statusMap["CHARGESHEETED"] || 0) / casesTotal) * 100) : 0, color: "#f59e0b" },
      { label: "Closed", count: statusMap["CLOSED"] || 0, pct: cases.length ? Math.round(((statusMap["CLOSED"] || 0) / casesTotal) * 100) : 0, color: "#10b981" },
    ];

    // 2. Evidence by Category breakdown (strictly DB-derived)
    const catMap: Record<string, number> = {};
    evidenceItems.forEach((e: any) => {
      const cat = e.evidenceCategory || "OTHER";
      catMap[cat] = (catMap[cat] || 0) + 1;
    });
    const evTotal = Math.max(1, evidenceItems.length);
    const audioCount = (catMap["AUDIO"] || 0) + (catMap["CALL_LOG"] || 0);
    const evidenceByCategory = [
      { label: "Chat", count: catMap["CHAT"] || 0, pct: evidenceItems.length ? Math.round(((catMap["CHAT"] || 0) / evTotal) * 100) : 0, color: "#10b981" },
      { label: "UPI/Financial", count: catMap["UPI_FINANCIAL"] || 0, pct: evidenceItems.length ? Math.round(((catMap["UPI_FINANCIAL"] || 0) / evTotal) * 100) : 0, color: "#38bdf8" },
      { label: "Audio", count: audioCount, pct: evidenceItems.length ? Math.round((audioCount / evTotal) * 100) : 0, color: "#f59e0b" },
      { label: "Documents", count: catMap["DOCUMENT"] || 0, pct: evidenceItems.length ? Math.round(((catMap["DOCUMENT"] || 0) / evTotal) * 100) : 0, color: "#a855f7" },
      { label: "Others", count: catMap["OTHER"] || 0, pct: evidenceItems.length ? Math.round(((catMap["OTHER"] || 0) / evTotal) * 100) : 0, color: "#64748b" },
    ];

    // 3. Entities by Type breakdown (strictly DB-derived)
    const entMap: Record<string, number> = {};
    const entGrouped = new Map<string, { value: string; type: string; occurrences: number; caseIds: Set<string> }>();
    entities.forEach((ent: any) => {
      const t = ent.entityType || "OTHER";
      entMap[t] = (entMap[t] || 0) + 1;
      const key = `${t}::${ent.normalizedValue || ent.rawValue || ""}`;
      if (!entGrouped.has(key)) {
        entGrouped.set(key, {
          value: ent.normalizedValue || ent.rawValue || "[UNKNOWN]",
          type: t,
          occurrences: 0,
          caseIds: new Set<string>(),
        });
      }
      const entry = entGrouped.get(key)!;
      entry.occurrences += 1;
      if (ent.caseId) entry.caseIds.add(ent.caseId);
    });
    const entTotal = Math.max(1, entities.length);
    const ifscBankCount = (entMap["IFSC"] || 0) + (entMap["ACCOUNT"] || 0) + (entMap["BANK_ACCOUNT"] || 0);
    const domainIpCount = (entMap["DOMAIN"] || 0) + (entMap["IP"] || 0) + (entMap["IP_ADDRESS"] || 0);
    const otherEntCount = (entMap["EMAIL"] || 0) + (entMap["NAME"] || 0) + (entMap["OTHER"] || 0);
    const entitiesByType = [
      { label: "Phone Number", count: entMap["PHONE"] || 0, pct: entities.length ? Math.round(((entMap["PHONE"] || 0) / entTotal) * 100) : 0, color: "#38bdf8" },
      { label: "UPI VPA", count: entMap["UPI"] || 0, pct: entities.length ? Math.round(((entMap["UPI"] || 0) / entTotal) * 100) : 0, color: "#10b981" },
      { label: "IFSC / Bank", count: ifscBankCount, pct: entities.length ? Math.round((ifscBankCount / entTotal) * 100) : 0, color: "#f59e0b" },
      { label: "Domain / IP", count: domainIpCount, pct: entities.length ? Math.round((domainIpCount / entTotal) * 100) : 0, color: "#a855f7" },
      { label: "Others", count: otherEntCount, pct: entities.length ? Math.round((otherEntCount / entTotal) * 100) : 0, color: "#64748b" },
    ];

    // 4. Top Entities derived from authorized DB records
    const topEntities = Array.from(entGrouped.values())
      .sort((a, b) => b.caseIds.size - a.caseIds.size || b.occurrences - a.occurrences)
      .slice(0, 6)
      .map((e) => ({
        value: e.value,
        type: e.type,
        occurrences: e.occurrences,
        linkedCases: `${e.caseIds.size} case${e.caseIds.size === 1 ? "" : "s"}`,
        riskLevel: e.caseIds.size >= 3 ? "HIGH" : e.caseIds.size >= 2 ? "MEDIUM" : "LOW",
      }));

    // 5. System Activity Trends (Last 7 Days from real AuditLog/Evidence/Report counts)
    const now = Date.now();
    const sevenDaysAgo = new Date(now - 6 * 24 * 60 * 60 * 1000);
    const [recentAudits, recentEvs] = await Promise.all([
      p.auditLog.findMany({
        where: { ...auditWhere, timestamp: { gte: sevenDaysAgo } },
        select: { timestamp: true, action: true },
      }),
      p.evidence.findMany({
        where: { ...evidenceWhere, uploadedAt: { gte: sevenDaysAgo } },
        select: { uploadedAt: true },
      }),
    ]);

    const dayLabels: string[] = [];
    const dayKeys: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now - i * 24 * 60 * 60 * 1000);
      dayKeys.push(d.toISOString().slice(0, 10));
      dayLabels.push(d.toLocaleDateString("en-US", { weekday: "short" }));
    }
    const evPerDay = new Array(7).fill(0);
    const repPerDay = new Array(7).fill(0);
    const actPerDay = new Array(7).fill(0);
    for (const ev of recentEvs) {
      const idx = dayKeys.indexOf(new Date(ev.uploadedAt).toISOString().slice(0, 10));
      if (idx >= 0) evPerDay[idx] += 1;
    }
    for (const a of recentAudits) {
      const idx = dayKeys.indexOf(new Date(a.timestamp).toISOString().slice(0, 10));
      if (idx >= 0) {
        actPerDay[idx] += 1;
        if (String(a.action || "").includes("REPORT")) repPerDay[idx] += 1;
      }
    }

    const activityTrend = {
      dates: dayLabels,
      evidenceUploads: evPerDay,
      entityExtractions: new Array(7).fill(0),
      reportsGenerated: repPerDay,
      userActions: actPerDay,
    };

    const highRiskEntities = Array.from(entGrouped.values()).filter((e) => e.caseIds.size >= 3).length;
    const counts = {
      totalCases: caseCount,
      totalEvidence: evidenceCount,
      totalEntities: entityCount,
      highRiskEntities,
      totalReports: reportCount,
      reportsGenerated: reportCount,
      totalActivities: auditCount,
    };

    return Response.json(
      {
        counts,
        kpiTotals: counts,
        casesByStatus,
        evidenceByCategory,
        entitiesByType,
        topEntities,
        sevenDayActivity: activityTrend,
        activityTrend,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[GET /api/reports/analytics] Error:", err);
    return Response.json({ error: "Failed to load analytics" }, { status: 500 });
  }

  });
}
