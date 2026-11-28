import { aggregateRows } from "./analytics";
import { ensureSeeded } from "./db";
import { RISK_SEVERITY } from "./risk";
import type {
  EvidenceMediaRecord,
  GeographyPerformance,
  GrantFinanceLine,
  GrantPerformanceRecord,
  GrantReportPayload,
  SchoolResponseRow,
} from "./types";

function parseMilestones(summary: string): GrantReportPayload["milestones"] {
  if (!summary.trim()) return [];
  return summary.split("|").map((part) => {
    const trimmed = part.trim();
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) {
      return { name: trimmed, status: "Recorded", owner: "Program Team" };
    }
    const name = trimmed.slice(0, colonIdx).trim();
    const rest = trimmed.slice(colonIdx + 1).trim();
    const parenMatch = rest.match(/^(.*?)\((.*?)\)$/);
    if (parenMatch) {
      return {
        name,
        status: parenMatch[1].trim(),
        owner: parenMatch[2].trim(),
      };
    }
    return { name, status: rest, owner: "Program Team" };
  });
}

export function getGrantReportPayload(
  grantId = "GRANT_AA_2025",
  month = "2025-09"
): GrantReportPayload {
  const db = ensureSeeded();

  const perfList = db
    .prepare(
      "SELECT DISTINCT grant_id, grant_name, donor, covered_districts FROM grant_performance ORDER BY grant_id"
    )
    .all() as Array<{
    grant_id: string;
    grant_name: string;
    donor: string;
    covered_districts: string;
  }>;

  const monthList = db
    .prepare("SELECT DISTINCT reporting_month FROM grant_performance ORDER BY reporting_month")
    .all() as Array<{ reporting_month: string }>;

  const validGrantId = perfList.some((g) => g.grant_id === grantId)
    ? grantId
    : perfList[0]?.grant_id ?? "GRANT_AA_2025";
  const validMonth = monthList.some((m) => m.reporting_month === month)
    ? month
    : monthList[monthList.length - 1]?.reporting_month ?? "2025-09";

  const performanceRaw = db
    .prepare(
      "SELECT * FROM grant_performance WHERE grant_id = ? AND reporting_month = ? LIMIT 1"
    )
    .get(validGrantId, validMonth) as unknown as GrantPerformanceRecord;
  const performance: GrantPerformanceRecord = { ...performanceRaw };

  const financeLines = (
    db
      .prepare(
        "SELECT * FROM grant_finance_lines WHERE grant_id = ? AND reporting_month = ? ORDER BY id"
      )
      .all(validGrantId, validMonth) as unknown as GrantFinanceLine[]
  ).map((line) => ({ ...line }));

  const totalApprovedUnits = financeLines.reduce((acc, l) => acc + l.approved_budget_units, 0);
  const totalMonthlyUtilizedUnits = financeLines.reduce(
    (acc, l) => acc + l.monthly_utilized_units,
    0
  );
  const totalCumulativeUtilizedUnits = financeLines.reduce(
    (acc, l) => acc + l.cumulative_utilized_units,
    0
  );
  const overallCumulativeUtilizationRate =
    totalApprovedUnits > 0 ? totalCumulativeUtilizedUnits / totalApprovedUnits : 0;

  // Fetch evidence media for this grant up to/including the selected month (or all for grant, prioritizing matching month)
  const allGrantMedia = (
    db
      .prepare(
        "SELECT * FROM evidence_media WHERE grant_id = ? ORDER BY CASE WHEN reporting_month = ? THEN 0 ELSE 1 END, reporting_month DESC, id"
      )
      .all(validGrantId, validMonth) as unknown as EvidenceMediaRecord[]
  ).map((m) => ({ ...m }));

  // Reconcile directly from school_responses for covered districts in reporting_month
  const coveredDistricts = performance.covered_districts
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean);

  const placeholders = coveredDistricts.map(() => "?").join(",");
  const schoolRows = (
    coveredDistricts.length > 0
      ? db
          .prepare(
            `SELECT * FROM school_responses WHERE reporting_month = ? AND district IN (${placeholders})`
          )
          .all(validMonth, ...coveredDistricts)
      : []
  ) as unknown as SchoolResponseRow[];

  const reconciledFromPrimary = aggregateRows(schoolRows, "all", "all");

  // District breakdown inside the grant's covered geography
  const byDistrict = new Map<string, SchoolResponseRow[]>();
  for (const r of schoolRows) {
    if (!byDistrict.has(r.district)) byDistrict.set(r.district, []);
    byDistrict.get(r.district)!.push(r);
  }

  const districtBreakdown: GeographyPerformance[] = Array.from(byDistrict.entries())
    .map(([name, rows]) => {
      const agg = aggregateRows(rows, "all", "all");
      return {
        ...agg,
        name,
        district: name,
        blockCount: new Set(rows.map((x) => x.block)).size,
        momAttendanceDeltaPp: null,
        momParticipationDeltaPp: null,
        momEvidenceDeltaPp: null,
        priorityScore:
          RISK_SEVERITY[agg.compositeRisk] * 100 + (1 - agg.attendanceRate) * 100,
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  return {
    options: {
      grants: perfList.map((g) => ({
        grantId: g.grant_id,
        grantName: g.grant_name,
        donor: g.donor,
        coveredDistricts: g.covered_districts
          .split(";")
          .map((d) => d.trim())
          .filter(Boolean),
      })),
      months: monthList.map((m) => m.reporting_month),
    },
    selectedGrantId: validGrantId,
    selectedMonth: validMonth,
    performance,
    reconciledFromPrimary,
    financeLines,
    financeSummary: {
      totalApprovedUnits,
      totalMonthlyUtilizedUnits,
      totalCumulativeUtilizedUnits,
      overallCumulativeUtilizationRate,
    },
    milestones: parseMilestones(performance.milestone_summary),
    evidenceMedia: allGrantMedia,
    districtBreakdown,
  };
}
