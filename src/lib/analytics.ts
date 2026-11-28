import { ensureSeeded } from "./db";
import {
  buildIndicatorClassification,
  classifyRate,
  explainRiskStatus,
  formatPct,
  RISK_SEVERITY,
} from "./risk";
import type {
  AggregatedMetrics,
  DashboardPayload,
  GeographyPerformance,
  GradeBreakdown,
  GradeFilter,
  MetricDelta,
  MonthlyTrendPoint,
  ProgramFilters,
  RecommendedAction,
  RiskTier,
  SchoolResponseRow,
  SubjectBreakdown,
  SubjectFilter,
} from "./types";

const MONTH_LABELS: Record<string, string> = {
  "2025-07": "Jul 2025",
  "2025-08": "Aug 2025",
  "2025-09": "Sep 2025",
};

const PREVIOUS_MONTH: Record<string, string | null> = {
  "2025-07": null,
  "2025-08": "2025-07",
  "2025-09": "2025-08",
};

function rowParticipates(
  row: SchoolResponseRow,
  grade: GradeFilter,
  subject: SubjectFilter
): boolean {
  if (row.pbl_conducted !== 1) return false;
  if (grade === "6" && row.conducted_class_6 !== 1) return false;
  if (grade === "7" && row.conducted_class_7 !== 1) return false;
  if (grade === "8" && row.conducted_class_8 !== 1) return false;

  if (subject === "Science") {
    return row.subject_taught === "Science" || row.subject_taught === "Math and Science";
  }
  if (subject === "Math") {
    return row.subject_taught === "Math" || row.subject_taught === "Math and Science";
  }
  return true;
}

function rowEnrollmentAndAttendance(
  row: SchoolResponseRow,
  grade: GradeFilter,
  subject: SubjectFilter
): { enrollment: number; attendance: number; expectedSessions: number } {
  const grades: Array<6 | 7 | 8> = grade === "all" ? [6, 7, 8] : [Number(grade) as 6 | 7 | 8];
  const subjectsPerGrade = subject === "all" ? 2 : 1;

  let enrollment = 0;
  let attendance = 0;

  for (const g of grades) {
    if (g === 6) {
      enrollment += row.c6_enrollment;
      if (subject === "all" || subject === "Science") attendance += row.c6_sci_attendance;
      if (subject === "all" || subject === "Math") attendance += row.c6_math_attendance;
    } else if (g === 7) {
      enrollment += row.c7_enrollment;
      if (subject === "all" || subject === "Science") attendance += row.c7_sci_attendance;
      if (subject === "all" || subject === "Math") attendance += row.c7_math_attendance;
    } else {
      enrollment += row.c8_enrollment;
      if (subject === "all" || subject === "Science") attendance += row.c8_sci_attendance;
      if (subject === "all" || subject === "Math") attendance += row.c8_math_attendance;
    }
  }

  return {
    enrollment,
    attendance,
    expectedSessions: enrollment * subjectsPerGrade,
  };
}

export function aggregateRows(
  rows: SchoolResponseRow[],
  grade: GradeFilter = "all",
  subject: SubjectFilter = "all"
): AggregatedMetrics {
  const totalSchools = rows.length;
  let participatingSchools = 0;
  let evidenceSchools = 0;
  let totalEnrollment = 0;
  let totalAttendance = 0;
  let expectedStudentSessions = 0;

  const riskDistribution: Record<RiskTier, number> = {
    "On Track": 0,
    Behind: 0,
    "At Risk": 0,
    Critical: 0,
  };

  for (const row of rows) {
    const participates = rowParticipates(row, grade, subject);
    if (participates) {
      participatingSchools++;
      if (row.evidence_submitted === 1) {
        evidenceSchools++;
      }
    }

    const counts = rowEnrollmentAndAttendance(row, grade, subject);
    totalEnrollment += counts.enrollment;
    totalAttendance += counts.attendance;
    expectedStudentSessions += counts.expectedSessions;

    const rowRate = counts.expectedSessions > 0 ? counts.attendance / counts.expectedSessions : 0;
    const rowRisk = classifyRate(rowRate);
    riskDistribution[rowRisk]++;
  }

  const participationRate = totalSchools > 0 ? participatingSchools / totalSchools : 0;
  const evidenceRate = totalSchools > 0 ? evidenceSchools / totalSchools : 0;
  const attendanceRate =
    expectedStudentSessions > 0 ? totalAttendance / expectedStudentSessions : 0;

  const participation = buildIndicatorClassification(participationRate);
  const evidence = buildIndicatorClassification(evidenceRate);
  const attendance = buildIndicatorClassification(attendanceRate);
  const { compositeRisk, drivingIndicator, riskExplanation } = explainRiskStatus({
    participation,
    evidence,
    attendance,
  });

  return {
    totalSchools,
    participatingSchools,
    participationRate,
    evidenceSchools,
    evidenceRate,
    totalEnrollment,
    totalAttendance,
    expectedStudentSessions,
    attendanceRate,
    compositeRisk,
    drivingIndicator,
    riskExplanation,
    indicators: { participation, evidence, attendance },
    riskDistribution,
  };
}

async function querySchoolRows(filters: Partial<ProgramFilters>): Promise<SchoolResponseRow[]> {
  const db = await ensureSeeded();
  const clauses: string[] = [];
  const params: Array<string> = [];

  if (filters.month && filters.month !== "all") {
    clauses.push("reporting_month = ?");
    params.push(filters.month);
  }
  if (filters.district && filters.district !== "all") {
    clauses.push("district = ?");
    params.push(filters.district);
  }
  if (filters.block && filters.block !== "all") {
    clauses.push("block = ?");
    params.push(filters.block);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  return db.queryAll<SchoolResponseRow>(
    `SELECT * FROM school_responses ${whereSql} ORDER BY district, block, school_code`,
    params
  );
}

async function getFilterOptions(): Promise<DashboardPayload["filterOptions"]> {
  const db = await ensureSeeded();
  const [monthRows, distBlockRows] = await Promise.all([
    db.queryAll<{ reporting_month: string }>(
      "SELECT DISTINCT reporting_month FROM school_responses ORDER BY reporting_month"
    ),
    db.queryAll<{ district: string; block: string }>(
      "SELECT DISTINCT district, block FROM school_responses ORDER BY district, block"
    ),
  ]);

  const blocksByDistrict: Record<string, string[]> = {};
  for (const r of distBlockRows) {
    if (!blocksByDistrict[r.district]) {
      blocksByDistrict[r.district] = [];
    }
    blocksByDistrict[r.district].push(r.block);
  }

  const districts = Object.keys(blocksByDistrict).sort((a, b) => a.localeCompare(b));

  return {
    months: monthRows.map((r) => r.reporting_month),
    districts,
    blocksByDistrict,
  };
}

function computeGeoList(
  currentRows: SchoolResponseRow[],
  prevRows: SchoolResponseRow[],
  keyFn: (row: SchoolResponseRow) => string,
  metaFn: (row: SchoolResponseRow) => { district?: string },
  grade: GradeFilter,
  subject: SubjectFilter
): GeographyPerformance[] {
  const grouped = new Map<string, SchoolResponseRow[]>();
  const prevGrouped = new Map<string, SchoolResponseRow[]>();
  const blockSets = new Map<string, Set<string>>();

  for (const r of currentRows) {
    const k = keyFn(r);
    if (!grouped.has(k)) grouped.set(k, []);
    grouped.get(k)!.push(r);
    if (!blockSets.has(k)) blockSets.set(k, new Set());
    blockSets.get(k)!.add(r.block);
  }

  for (const r of prevRows) {
    const k = keyFn(r);
    if (!prevGrouped.has(k)) prevGrouped.set(k, []);
    prevGrouped.get(k)!.push(r);
  }

  const list: GeographyPerformance[] = [];
  for (const [name, rows] of grouped.entries()) {
    const agg = aggregateRows(rows, grade, subject);
    const pRows = prevGrouped.get(name);
    const prevAgg = pRows && pRows.length > 0 ? aggregateRows(pRows, grade, subject) : null;

    const momAttendanceDeltaPp = prevAgg
      ? Number(((agg.attendanceRate - prevAgg.attendanceRate) * 100).toFixed(1))
      : null;
    const momParticipationDeltaPp = prevAgg
      ? Number(((agg.participationRate - prevAgg.participationRate) * 100).toFixed(1))
      : null;
    const momEvidenceDeltaPp = prevAgg
      ? Number(((agg.evidenceRate - prevAgg.evidenceRate) * 100).toFixed(1))
      : null;

    const severityWeight = RISK_SEVERITY[agg.compositeRisk] * 100;
    const deficitScore =
      (1 - agg.attendanceRate) * 45 +
      (1 - agg.evidenceRate) * 30 +
      (1 - agg.participationRate) * 25;
    const priorityScore = Number((severityWeight + deficitScore).toFixed(2));

    list.push({
      ...agg,
      name,
      district: metaFn(rows[0]).district,
      blockCount: blockSets.get(name)?.size,
      momAttendanceDeltaPp,
      momParticipationDeltaPp,
      momEvidenceDeltaPp,
      priorityScore,
    });
  }

  return list;
}

function buildGradeBreakdown(
  rows: SchoolResponseRow[],
  subject: SubjectFilter
): GradeBreakdown[] {
  const grades: Array<"6" | "7" | "8"> = ["6", "7", "8"];
  return grades.map((g) => {
    const agg = aggregateRows(rows, g, subject);
    return {
      grade: `Class ${g}`,
      enrollment: agg.totalEnrollment,
      attendance: agg.totalAttendance,
      attendanceRate: agg.attendanceRate,
      conductedSchools: agg.participatingSchools,
      participationRate: agg.participationRate,
      status: agg.compositeRisk,
    };
  });
}

function buildSubjectBreakdown(
  rows: SchoolResponseRow[],
  grade: GradeFilter
): SubjectBreakdown[] {
  const subjects: Array<"Science" | "Math"> = ["Science", "Math"];
  return subjects.map((subj) => {
    const agg = aggregateRows(rows, grade, subj);
    return {
      subject: subj,
      taughtSchools: agg.participatingSchools,
      attendance: agg.totalAttendance,
      expectedSessions: agg.expectedStudentSessions,
      attendanceRate: agg.attendanceRate,
      status: agg.indicators.attendance.status,
    };
  });
}

function makeDelta(
  current: number,
  previous: number | null,
  previousMonth: string | null,
  isRate: boolean
): MetricDelta {
  if (previous === null) {
    return { current, previous: null, deltaPp: null, previousMonth: null };
  }
  const diff = isRate
    ? Number(((current - previous) * 100).toFixed(1))
    : current - previous;
  return {
    current,
    previous,
    deltaPp: diff,
    previousMonth,
  };
}

async function syncRecommendedActions(params: {
  month: string;
  summary: AggregatedMetrics;
  priorityDistricts: GeographyPerformance[];
  priorityBlocks: GeographyPerformance[];
  gradeBreakdown: GradeBreakdown[];
  subjectBreakdown: SubjectBreakdown[];
}): Promise<RecommendedAction[]> {
  const db = await ensureSeeded();
  const candidates: RecommendedAction[] = [];

  const worstDist = params.priorityDistricts[0];
  if (worstDist) {
    candidates.push({
      id: `act-${params.month}-dist-${worstDist.name.replace(/\s+/g, "-").toLowerCase()}`,
      reportingMonth: params.month,
      scopeType: "district",
      scopeLabel: worstDist.name,
      title: `Field review & attendance recovery sprint in ${worstDist.name}`,
      rationale: worstDist.riskExplanation,
      owner: "District Program Lead",
      priority: worstDist.compositeRisk === "Critical" ? "P0 - Critical" : "P1 - High",
      dueDate: params.month === "2025-09" ? "2025-10-15" : "2025-09-15",
      status: "Open",
      linkedMetric: `${worstDist.drivingIndicator} Rate`,
      linkedValue: Number((worstDist.indicators.attendance.rate * 100).toFixed(1)),
    });
  }

  const worstBlock = params.priorityBlocks[0];
  if (worstBlock) {
    candidates.push({
      id: `act-${params.month}-blk-${worstBlock.name.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}`,
      reportingMonth: params.month,
      scopeType: "block",
      scopeLabel: worstBlock.name,
      title: `Cluster mentor coaching in ${worstBlock.name}`,
      rationale: `${worstBlock.participatingSchools}/${worstBlock.totalSchools} schools conducted PBL (${formatPct(
        worstBlock.participationRate
      )}), with ${formatPct(worstBlock.evidenceRate)} evidence and ${formatPct(
        worstBlock.attendanceRate
      )} attendance.`,
      owner: "Block Academic Coordinator",
      priority: worstBlock.compositeRisk === "Critical" ? "P0 - Critical" : "P1 - High",
      dueDate: params.month === "2025-09" ? "2025-10-10" : "2025-09-10",
      status: "Open",
      linkedMetric: "Composite Block Attendance",
      linkedValue: Number((worstBlock.attendanceRate * 100).toFixed(1)),
    });
  }

  const worstGrade = [...params.gradeBreakdown].sort(
    (a, b) => a.attendanceRate - b.attendanceRate
  )[0];
  if (worstGrade) {
    candidates.push({
      id: `act-${params.month}-grade-${worstGrade.grade.replace(/\s+/g, "-").toLowerCase()}`,
      reportingMonth: params.month,
      scopeType: "grade",
      scopeLabel: worstGrade.grade,
      title: `Targeted student mobilization for ${worstGrade.grade} PBL sessions`,
      rationale: `${worstGrade.grade} has the lowest attendance rate at ${formatPct(
        worstGrade.attendanceRate
      )} across ${worstGrade.enrollment.toLocaleString("en-IN")} enrolled students.`,
      owner: "School Heads & Facilitators",
      priority: worstGrade.attendanceRate < 0.6 ? "P1 - High" : "P2 - Medium",
      dueDate: params.month === "2025-09" ? "2025-10-18" : "2025-09-18",
      status: "Open",
      linkedMetric: `${worstGrade.grade} Attendance Rate`,
      linkedValue: Number((worstGrade.attendanceRate * 100).toFixed(1)),
    });
  }

  const worstSubj = [...params.subjectBreakdown].sort(
    (a, b) => a.attendanceRate - b.attendanceRate
  )[0];
  if (worstSubj) {
    candidates.push({
      id: `act-${params.month}-subj-${worstSubj.subject.toLowerCase()}`,
      reportingMonth: params.month,
      scopeType: "subject",
      scopeLabel: `${worstSubj.subject} PBL`,
      title: `Refresh teacher facilitation guide for ${worstSubj.subject} PBL`,
      rationale: `${worstSubj.subject} attendance stands at ${formatPct(
        worstSubj.attendanceRate
      )} (${worstSubj.taughtSchools} participating schools).`,
      owner: "Curriculum & Pedagogy Team",
      priority: worstSubj.attendanceRate < 0.6 ? "P1 - High" : "P2 - Medium",
      dueDate: params.month === "2025-09" ? "2025-10-20" : "2025-09-20",
      status: "Open",
      linkedMetric: `${worstSubj.subject} Attendance Rate`,
      linkedValue: Number((worstSubj.attendanceRate * 100).toFixed(1)),
    });
  }

  candidates.push({
    id: `act-${params.month}-evidence-closure`,
    reportingMonth: params.month,
    scopeType: "grant",
    scopeLabel: "Grant Evidence Readiness",
    title: "Close evidence-submission gap in active participating schools",
    rationale: `${params.summary.participatingSchools - params.summary.evidenceSchools} schools conducted PBL without uploading evidence (Evidence rate: ${formatPct(
      params.summary.evidenceRate
    )}).`,
    owner: "M&E Lead",
    priority: params.summary.evidenceRate < 0.75 ? "P1 - High" : "P2 - Medium",
    dueDate: params.month === "2025-09" ? "2025-10-12" : "2025-09-12",
    status: "Open",
    linkedMetric: "Evidence Submission Rate",
    linkedValue: Number((params.summary.evidenceRate * 100).toFixed(1)),
  });

  // Upsert metadata without overwriting user-updated status if already persisted
  for (const c of candidates) {
    await db.execute(
      `INSERT INTO recommended_actions (
        id, reporting_month, scope_type, scope_label, title, rationale,
        owner, priority, due_date, status, linked_metric, linked_value
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO NOTHING`,
      [
        c.id,
        c.reportingMonth,
        c.scopeType,
        c.scopeLabel,
        c.title,
        c.rationale,
        c.owner,
        c.priority,
        c.dueDate,
        c.status,
        c.linkedMetric,
        c.linkedValue,
      ]
    );
  }

  const ids = candidates.map((c) => c.id);
  const placeholders = ids.map(() => "?").join(",");
  const persisted = await db.queryAll<{
    id: string;
    reporting_month: string;
    scope_type: RecommendedAction["scopeType"];
    scope_label: string;
    title: string;
    rationale: string;
    owner: string;
    priority: RecommendedAction["priority"];
    due_date: string;
    status: RecommendedAction["status"];
    linked_metric: string;
    linked_value: number;
  }>(`SELECT * FROM recommended_actions WHERE id IN (${placeholders})`, ids);

  const statusById = new Map(persisted.map((p) => [p.id, p.status]));
  return candidates.map((c) => ({
    ...c,
    status: statusById.get(c.id) ?? c.status,
  }));
}

export async function updateRecommendedActionStatus(
  id: string,
  status: RecommendedAction["status"]
): Promise<RecommendedAction | null> {
  const db = await ensureSeeded();
  await db.execute("UPDATE recommended_actions SET status = ? WHERE id = ?", [status, id]);
  const row = await db.queryOne<{
    id: string;
    reporting_month: string;
    scope_type: RecommendedAction["scopeType"];
    scope_label: string;
    title: string;
    rationale: string;
    owner: string;
    priority: RecommendedAction["priority"];
    due_date: string;
    status: RecommendedAction["status"];
    linked_metric: string;
    linked_value: number;
  }>("SELECT * FROM recommended_actions WHERE id = ?", [id]);
  if (!row) return null;
  return {
    id: row.id,
    reportingMonth: row.reporting_month,
    scopeType: row.scope_type,
    scopeLabel: row.scope_label,
    title: row.title,
    rationale: row.rationale,
    owner: row.owner,
    priority: row.priority,
    dueDate: row.due_date,
    status: row.status,
    linkedMetric: row.linked_metric,
    linkedValue: row.linked_value,
  };
}

export async function getDashboardPayload(
  rawFilters?: Partial<ProgramFilters>
): Promise<DashboardPayload> {
  const filterOptions = await getFilterOptions();
  const filters: ProgramFilters = {
    month: rawFilters?.month || "2025-09",
    district: rawFilters?.district || "all",
    block: rawFilters?.block || "all",
    grade: (rawFilters?.grade as GradeFilter) || "all",
    subject: (rawFilters?.subject as SubjectFilter) || "all",
  };

  // Validate block belongs to selected district
  if (
    filters.district !== "all" &&
    filters.block !== "all" &&
    !(filterOptions.blocksByDistrict[filters.district] ?? []).includes(filters.block)
  ) {
    filters.block = "all";
  }

  // Fetch all 3 months for the selected geography once to minimize DB round-trips
  const allMonthRowsForGeo = await querySchoolRows({
    month: "all",
    district: filters.district,
    block: filters.block,
  });

  const rowsByMonth = new Map<string, SchoolResponseRow[]>();
  for (const r of allMonthRowsForGeo) {
    if (!rowsByMonth.has(r.reporting_month)) rowsByMonth.set(r.reporting_month, []);
    rowsByMonth.get(r.reporting_month)!.push(r);
  }

  const currentRows =
    filters.month === "all"
      ? allMonthRowsForGeo
      : rowsByMonth.get(filters.month) ?? [];
  const summary = aggregateRows(currentRows, filters.grade, filters.subject);

  // Determine comparison month for MoM movement
  const prevMonth =
    filters.month === "all" ? "2025-07" : PREVIOUS_MONTH[filters.month] ?? null;
  const comparisonCurrentRows =
    filters.month === "all"
      ? rowsByMonth.get("2025-09") ?? []
      : currentRows;
  const comparisonCurrentSummary =
    filters.month === "all"
      ? aggregateRows(comparisonCurrentRows, filters.grade, filters.subject)
      : summary;

  const prevRows = prevMonth ? rowsByMonth.get(prevMonth) ?? [] : [];
  const prevSummary =
    prevRows.length > 0 ? aggregateRows(prevRows, filters.grade, filters.subject) : null;

  const momMovements = {
    participationRate: makeDelta(
      comparisonCurrentSummary.participationRate,
      prevSummary ? prevSummary.participationRate : null,
      prevMonth,
      true
    ),
    evidenceRate: makeDelta(
      comparisonCurrentSummary.evidenceRate,
      prevSummary ? prevSummary.evidenceRate : null,
      prevMonth,
      true
    ),
    attendanceRate: makeDelta(
      comparisonCurrentSummary.attendanceRate,
      prevSummary ? prevSummary.attendanceRate : null,
      prevMonth,
      true
    ),
    participatingSchools: makeDelta(
      comparisonCurrentSummary.participatingSchools,
      prevSummary ? prevSummary.participatingSchools : null,
      prevMonth,
      false
    ),
  };

  // Monthly trend across all 3 months with district/block/grade/subject filters applied
  const monthlyTrend: MonthlyTrendPoint[] = filterOptions.months.map((m) => {
    const mRows = rowsByMonth.get(m) ?? [];
    const mAgg = aggregateRows(mRows, filters.grade, filters.subject);
    return {
      month: m,
      label: MONTH_LABELS[m] ?? m,
      totalSchools: mAgg.totalSchools,
      participatingSchools: mAgg.participatingSchools,
      participationRate: mAgg.participationRate,
      evidenceRate: mAgg.evidenceRate,
      attendanceRate: mAgg.attendanceRate,
      compositeRisk: mAgg.compositeRisk,
    };
  });

  // Geography performance lists
  const districtPerformance = computeGeoList(
    currentRows,
    prevRows,
    (r) => r.district,
    (r) => ({ district: r.district }),
    filters.grade,
    filters.subject
  );

  const topDistricts = [...districtPerformance]
    .sort((a, b) => b.attendanceRate - a.attendanceRate)
    .slice(0, 6);
  const priorityDistricts = [...districtPerformance]
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 8);

  const blockPerformance = computeGeoList(
    currentRows,
    prevRows,
    (r) => r.block,
    (r) => ({ district: r.district }),
    filters.grade,
    filters.subject
  );

  const topBlocks = [...blockPerformance]
    .sort((a, b) => b.attendanceRate - a.attendanceRate)
    .slice(0, 6);
  const priorityBlocks = [...blockPerformance]
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 10);

  const gradeBreakdown = buildGradeBreakdown(currentRows, filters.subject);
  const subjectBreakdown = buildSubjectBreakdown(currentRows, filters.grade);

  const monthLabel =
    filters.month === "all"
      ? "Jul–Sep 2025 (Combined)"
      : MONTH_LABELS[filters.month] ?? filters.month;
  const scopeLabel =
    filters.block !== "all"
      ? filters.block
      : filters.district !== "all"
        ? filters.district
        : "All 38 Focus Districts";

  const onTrackDistrictCount = districtPerformance.filter(
    (d) => d.compositeRisk === "On Track"
  ).length;
  const criticalOrAtRiskDistricts = districtPerformance.filter(
    (d) => d.compositeRisk === "Critical" || d.compositeRisk === "At Risk"
  );

  const momSign = (val: number | null) =>
    val === null ? "N/A (baseline month)" : `${val >= 0 ? "+" : ""}${val.toFixed(1)} pp`;

  const reviewSummary: DashboardPayload["reviewSummary"] = {
    headline: `${monthLabel} Program Review — ${scopeLabel}: ${summary.compositeRisk} (${formatPct(
      summary.participationRate
    )} participation, ${formatPct(summary.evidenceRate)} evidence, ${formatPct(
      summary.attendanceRate
    )} attendance)`,
    achievements: [
      `${summary.participatingSchools.toLocaleString("en-IN")} of ${summary.totalSchools.toLocaleString(
        "en-IN"
      )} school records conducted PBL (${formatPct(summary.participationRate)}).`,
      `${summary.evidenceSchools.toLocaleString("en-IN")} schools submitted completion evidence (${formatPct(
        summary.evidenceRate
      )}).`,
      `${onTrackDistrictCount} of ${districtPerformance.length} district(s) achieved composite On Track status (>=75% across all three indicators).`,
      topDistricts[0]
        ? `Top performing district in view: ${topDistricts[0].name} with ${formatPct(
            topDistricts[0].attendanceRate
          )} attendance and ${formatPct(topDistricts[0].participationRate)} participation.`
        : "No district records available for selected slice.",
    ],
    momChanges: [
      `Participation rate MoM movement: ${momSign(momMovements.participationRate.deltaPp)} vs ${
        prevMonth ? MONTH_LABELS[prevMonth] : "baseline"
      }.`,
      `Evidence submission MoM movement: ${momSign(momMovements.evidenceRate.deltaPp)} vs ${
        prevMonth ? MONTH_LABELS[prevMonth] : "baseline"
      }.`,
      `Attendance rate MoM movement: ${momSign(momMovements.attendanceRate.deltaPp)} vs ${
        prevMonth ? MONTH_LABELS[prevMonth] : "baseline"
      }.`,
    ],
    riskHighlights: [
      summary.riskExplanation,
      `${criticalOrAtRiskDistricts.length} district(s) are currently At Risk or Critical; ${summary.riskDistribution.Critical} school records fall in the Critical (<35% attendance) band.`,
      `Gap between PBL conducted (${summary.participatingSchools}) and evidence submitted (${summary.evidenceSchools}) leaves ${
        summary.participatingSchools - summary.evidenceSchools
      } conducted schools without verified evidence.`,
    ],
    priorityGeographies: priorityDistricts
      .slice(0, 4)
      .map(
        (d) =>
          `${d.name} [${d.compositeRisk}] — Attendance ${formatPct(
            d.attendanceRate
          )}, Evidence ${formatPct(d.evidenceRate)}, Participation ${formatPct(d.participationRate)}`
      ),
    discussionPrompts: [
      priorityDistricts[0]
        ? `What block-level bottlenecks explain ${priorityDistricts[0].name}'s ${priorityDistricts[0].compositeRisk} status (driven by ${priorityDistricts[0].drivingIndicator} at ${formatPct(
            priorityDistricts[0].indicators.attendance.rate
          )})?`
        : "Which district barriers need immediate field support?",
      `How can field mentors convert the ${
        summary.participatingSchools - summary.evidenceSchools
      } schools that conducted PBL without submitting evidence before the next reporting cycle?`,
      (() => {
        const weakGrade = [...gradeBreakdown].sort(
          (a, b) => a.attendanceRate - b.attendanceRate
        )[0];
        return weakGrade
          ? `${weakGrade.grade} shows the lowest attendance (${formatPct(
              weakGrade.attendanceRate
            )}) — do facilitators need grade-specific scheduling or classroom support?`
          : "Are grade-level attendance disparities linked to timetable clashes?";
      })(),
    ],
  };

  const recommendedActions = await syncRecommendedActions({
    month: filters.month,
    summary,
    priorityDistricts,
    priorityBlocks,
    gradeBreakdown,
    subjectBreakdown,
  });

  const sampleSchools = currentRows.slice(0, 60).map((r) => {
    const counts = rowEnrollmentAndAttendance(r, filters.grade, filters.subject);
    const rate = counts.expectedSessions > 0 ? counts.attendance / counts.expectedSessions : 0;
    return {
      schoolCode: r.school_code,
      schoolName: r.school_name,
      district: r.district,
      block: r.block,
      pblConducted: rowParticipates(r, filters.grade, filters.subject),
      evidenceSubmitted: r.evidence_submitted === 1,
      classesConducted: r.classes_conducted_raw,
      subjectTaught: r.subject_taught,
      enrollment: counts.enrollment,
      attendance: counts.attendance,
      attendanceRate: rate,
      riskStatus: classifyRate(rate),
    };
  });

  return {
    filters,
    filterOptions,
    summary,
    momMovements,
    monthlyTrend,
    districtPerformance,
    topDistricts,
    priorityDistricts,
    blockPerformance,
    topBlocks,
    priorityBlocks,
    gradeBreakdown,
    subjectBreakdown,
    reviewSummary,
    recommendedActions,
    sampleSchools,
  };
}
