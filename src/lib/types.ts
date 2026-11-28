export type RiskTier = "On Track" | "Behind" | "At Risk" | "Critical";

export type GradeFilter = "all" | "6" | "7" | "8";
export type SubjectFilter = "all" | "Science" | "Math";

export interface ProgramFilters {
  month: string; // '2025-07' | '2025-08' | '2025-09' | 'all'
  district: string; // 'all' | district name
  block: string; // 'all' | block name
  grade: GradeFilter;
  subject: SubjectFilter;
}

export interface SchoolResponseRow {
  id: number;
  reporting_month: string;
  submitted_at: string;
  school_name: string;
  school_code: string;
  district: string;
  block: string;
  pbl_conducted: number;
  evidence_submitted: number;
  classes_conducted_raw: string;
  conducted_class_6: number;
  conducted_class_7: number;
  conducted_class_8: number;
  subject_taught: string;
  c6_enrollment: number;
  c6_sci_attendance: number;
  c6_math_attendance: number;
  c7_enrollment: number;
  c7_sci_attendance: number;
  c7_math_attendance: number;
  c8_enrollment: number;
  c8_sci_attendance: number;
  c8_math_attendance: number;
  total_enrollment: number;
  total_attendance: number;
  attendance_rate: number;
  csv_risk_status: string;
}

export interface IndicatorClassification {
  rate: number;
  status: RiskTier;
  gapToOnTrackPp: number;
}

export interface AggregatedMetrics {
  totalSchools: number;
  participatingSchools: number;
  participationRate: number;
  evidenceSchools: number;
  evidenceRate: number;
  totalEnrollment: number;
  totalAttendance: number;
  expectedStudentSessions: number;
  attendanceRate: number;
  compositeRisk: RiskTier;
  drivingIndicator: "Participation" | "Evidence Submission" | "Attendance";
  riskExplanation: string;
  indicators: {
    participation: IndicatorClassification;
    evidence: IndicatorClassification;
    attendance: IndicatorClassification;
  };
  riskDistribution: Record<RiskTier, number>;
}

export interface MetricDelta {
  current: number;
  previous: number | null;
  deltaPp: number | null; // percentage points for rates, or raw diff for counts
  previousMonth: string | null;
}

export interface GeographyPerformance extends AggregatedMetrics {
  name: string;
  district?: string;
  blockCount?: number;
  momAttendanceDeltaPp: number | null;
  momParticipationDeltaPp: number | null;
  momEvidenceDeltaPp: number | null;
  priorityScore: number; // higher = needs follow-up more urgently
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  totalSchools: number;
  participatingSchools: number;
  participationRate: number;
  evidenceRate: number;
  attendanceRate: number;
  compositeRisk: RiskTier;
}

export interface GradeBreakdown {
  grade: string;
  enrollment: number;
  attendance: number;
  attendanceRate: number;
  conductedSchools: number;
  participationRate: number;
  status: RiskTier;
}

export interface SubjectBreakdown {
  subject: string;
  taughtSchools: number;
  attendance: number;
  expectedSessions: number;
  attendanceRate: number;
  status: RiskTier;
}

export interface RecommendedAction {
  id: string;
  reportingMonth: string;
  scopeType: "district" | "block" | "grade" | "subject" | "grant";
  scopeLabel: string;
  title: string;
  rationale: string;
  owner: string;
  priority: "P0 - Critical" | "P1 - High" | "P2 - Medium";
  dueDate: string;
  status: "Open" | "In Progress" | "Resolved";
  linkedMetric: string;
  linkedValue: number;
}

export interface DashboardPayload {
  filters: ProgramFilters;
  filterOptions: {
    months: string[];
    districts: string[];
    blocksByDistrict: Record<string, string[]>;
  };
  summary: AggregatedMetrics;
  momMovements: {
    participationRate: MetricDelta;
    evidenceRate: MetricDelta;
    attendanceRate: MetricDelta;
    participatingSchools: MetricDelta;
  };
  monthlyTrend: MonthlyTrendPoint[];
  districtPerformance: GeographyPerformance[];
  topDistricts: GeographyPerformance[];
  priorityDistricts: GeographyPerformance[];
  blockPerformance: GeographyPerformance[];
  topBlocks: GeographyPerformance[];
  priorityBlocks: GeographyPerformance[];
  gradeBreakdown: GradeBreakdown[];
  subjectBreakdown: SubjectBreakdown[];
  reviewSummary: {
    headline: string;
    achievements: string[];
    momChanges: string[];
    riskHighlights: string[];
    priorityGeographies: string[];
    discussionPrompts: string[];
  };
  recommendedActions: RecommendedAction[];
  sampleSchools: Array<{
    schoolCode: string;
    schoolName: string;
    district: string;
    block: string;
    pblConducted: boolean;
    evidenceSubmitted: boolean;
    classesConducted: string;
    subjectTaught: string;
    enrollment: number;
    attendance: number;
    attendanceRate: number;
    riskStatus: RiskTier;
  }>;
}

export interface GrantFinanceLine {
  id: number;
  grant_id: string;
  donor: string;
  grant_name: string;
  period_start: string;
  period_end: string;
  covered_districts: string;
  reporting_month: string;
  budget_line: string;
  approved_budget_units: number;
  monthly_utilized_units: number;
  cumulative_utilized_units: number;
  cumulative_utilization_rate: number;
  finance_note: string;
}

export interface GrantPerformanceRecord {
  id: number;
  grant_id: string;
  donor: string;
  grant_name: string;
  reporting_month: string;
  period_end_date: string;
  report_due_date: string;
  report_status: string;
  covered_districts: string;
  sampled_school_records: number;
  schools_completed_pbl: number;
  pbl_completion_rate: number;
  schools_with_evidence: number;
  evidence_submission_rate: number;
  total_enrollment: number;
  total_attendance: number;
  attendance_rate: number;
  risk_status: string;
  milestone_summary: string;
  draft_report_text: string;
}

export interface EvidenceMediaRecord {
  id: number;
  record_id: string;
  record_type: string;
  grant_id: string;
  donor: string;
  reporting_month: string;
  district: string;
  title: string;
  summary_or_caption: string;
  file_name: string;
  relative_path: string;
  public_url: string;
  usage_note: string;
}

export interface GrantReportPayload {
  options: {
    grants: Array<{ grantId: string; grantName: string; donor: string; coveredDistricts: string[] }>;
    months: string[];
  };
  selectedGrantId: string;
  selectedMonth: string;
  performance: GrantPerformanceRecord;
  reconciledFromPrimary: AggregatedMetrics;
  financeLines: GrantFinanceLine[];
  financeSummary: {
    totalApprovedUnits: number;
    totalMonthlyUtilizedUnits: number;
    totalCumulativeUtilizedUnits: number;
    overallCumulativeUtilizationRate: number;
  };
  milestones: Array<{
    name: string;
    status: string;
    owner: string;
  }>;
  evidenceMedia: EvidenceMediaRecord[];
  districtBreakdown: GeographyPerformance[];
}

export interface NarrativeResult {
  mode: "ai" | "deterministic";
  provider: string;
  aiDisabled: boolean;
  generatedAt: string;
  title: string;
  narrative: string;
  sections: Array<{
    heading: string;
    content: string;
  }>;
  traceability: {
    factsUsed: Array<{ label: string; value: string; source: string }>;
    citedEvidenceIds: string[];
    validationPassed: boolean;
    validationNotes: string[];
  };
}
