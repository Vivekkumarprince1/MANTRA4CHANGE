"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  Filter,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type {
  DashboardPayload,
  GradeFilter,
  GrantReportPayload,
  ProgramFilters,
  RecommendedAction,
  SubjectFilter,
} from "@/lib/types";
import { GrantReportingPanel } from "./GrantReportingPanel";
import { MethodologyPanel } from "./MethodologyPanel";
import { MonthlyTrendChart } from "./MonthlyTrendChart";
import { ReviewPrepPanel } from "./ReviewPrepPanel";
import { RiskBadge } from "./RiskBadge";

type WorkspaceTab = "dashboard" | "review" | "grant" | "methodology";

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

function DeltaPill({ deltaPp, label }: { deltaPp: number | null; label?: string }) {
  if (deltaPp === null) {
    return (
      <span className="font-mono-code inline-flex items-center rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)]">
        Baseline month
      </span>
    );
  }
  const positive = deltaPp >= 0;
  return (
    <span
      className={`font-mono-code inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium ${
        positive
          ? "bg-[var(--risk-ontrack-bg)] text-[var(--risk-ontrack-fg)]"
          : "bg-[var(--risk-critical-bg)] text-[var(--risk-critical-fg)]"
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3 w-3" />
      ) : (
        <ArrowDownRight className="h-3 w-3" />
      )}
      {positive ? "+" : ""}
      {deltaPp.toFixed(1)} pp {label ?? "MoM"}
    </span>
  );
}

export function ProgramWorkspace({
  initialDashboard,
  initialGrant,
  aiConfiguredOnServer,
  aiDisabledByEnv,
}: {
  initialDashboard: DashboardPayload;
  initialGrant: GrantReportPayload;
  aiConfiguredOnServer: boolean;
  aiDisabledByEnv: boolean;
}) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("dashboard");
  const [dashboard, setDashboard] = useState<DashboardPayload>(initialDashboard);
  const [filters, setFilters] = useState<ProgramFilters>(initialDashboard.filters);
  const [loading, setLoading] = useState(false);

  // Live Review toggle: defaults to deterministic if env disables AI or no API key, and can always be toggled manually
  const [aiDisabled, setAiDisabled] = useState<boolean>(
    aiDisabledByEnv || !aiConfiguredOnServer
  );

  const [geoMode, setGeoMode] = useState<"districts" | "blocks">("districts");
  const [geoSearch, setGeoSearch] = useState("");
  const [geoSort, setGeoSort] = useState<"priority" | "best">("priority");

  async function applyFilters(next: ProgramFilters) {
    setFilters(next);
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        month: next.month,
        district: next.district,
        block: next.block,
        grade: next.grade,
        subject: next.subject,
      });
      const res = await fetch(`/api/dashboard?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to refresh dashboard");
      const data = (await res.json()) as DashboardPayload;
      setDashboard(data);
      setFilters(data.filters);
    } finally {
      setLoading(false);
    }
  }

  const resetFilters = () => {
    void applyFilters({
      month: "2025-09",
      district: "all",
      block: "all",
      grade: "all",
      subject: "all",
    });
  };

  const availableBlocks = useMemo(() => {
    if (filters.district !== "all") {
      return dashboard.filterOptions.blocksByDistrict[filters.district] ?? [];
    }
    return Object.values(dashboard.filterOptions.blocksByDistrict).flat().sort();
  }, [filters.district, dashboard.filterOptions.blocksByDistrict]);

  const displayedGeos = useMemo(() => {
    const base =
      geoMode === "districts" ? dashboard.districtPerformance : dashboard.blockPerformance;
    const filtered = geoSearch.trim()
      ? base.filter((g) => g.name.toLowerCase().includes(geoSearch.toLowerCase()))
      : base;

    return [...filtered].sort((a, b) =>
      geoSort === "priority"
        ? b.priorityScore - a.priorityScore
        : b.attendanceRate - a.attendanceRate
    );
  }, [
    geoMode,
    geoSearch,
    geoSort,
    dashboard.districtPerformance,
    dashboard.blockPerformance,
  ]);

  const handleActionUpdated = (updated: RecommendedAction) => {
    setDashboard((prev) => ({
      ...prev,
      recommendedActions: prev.recommendedActions.map((a) =>
        a.id === updated.id ? updated : a
      ),
    }));
  };

  const { summary, momMovements } = dashboard;
  const totalDistCount =
    summary.riskDistribution["On Track"] +
    summary.riskDistribution.Behind +
    summary.riskDistribution["At Risk"] +
    summary.riskDistribution.Critical;

  return (
    <div className="min-h-screen pb-16">
      {/* Editorial Top Masthead */}
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-code rounded bg-[var(--accent-forest)] px-2 py-0.5 text-[11px] font-semibold text-white">
                  MANTRA4CHANGE
                </span>
                <span className="font-mono-code rounded border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-0.5 text-[11px] text-[var(--ink-muted)]">
                  Synthetic Assessment Dataset · Jul–Sep 2025
                </span>
              </div>
              <h1 className="font-display mt-1.5 text-2xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                PBL Program Intelligence &amp; Grant Reporting Assistant
              </h1>
            </div>

            {/* Guardrail / Live Review Toggle */}
            <div className="no-print flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setAiDisabled((v) => !v)}
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  aiDisabled
                    ? "border-[#b6dfc6] bg-[#e6f4ec] text-[#145a3a]"
                    : "border-[#f2d48c] bg-[#fef5df] text-[#8c5a00]"
                }`}
                title="Toggle AI narrative mode vs 100% deterministic fallback mode"
              >
                {aiDisabled ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <ShieldAlert className="h-4 w-4" />
                )}
                <div className="text-left">
                  <div>
                    {aiDisabled ? "AI Disabled (100% Deterministic)" : "AI Narrative Active"}
                  </div>
                  <div className="text-[10px] font-normal opacity-80">
                    {aiConfiguredOnServer
                      ? "Click to toggle guardrail demo"
                      : "No API key set — running deterministic engine"}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="no-print mt-4 flex flex-wrap gap-1.5 border-t border-[var(--border-hairline)] pt-3">
            {[
              { id: "dashboard" as const, label: "Program Intelligence", icon: BarChart3 },
              {
                id: "review" as const,
                label: "Review Prep & Actions",
                icon: ClipboardCheck,
              },
              {
                id: "grant" as const,
                label: "Grant Reporting Assistant",
                icon: FileSpreadsheet,
              },
              {
                id: "methodology" as const,
                label: "Data Model & Risk Rules",
                icon: BookOpen,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-[var(--ink-primary)] text-white shadow-xs"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {/* Interactive Program Review Filters (visible on Dashboard & Review Prep) */}
        {(activeTab === "dashboard" || activeTab === "review") && (
          <section className="no-print rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[var(--ink-muted)] uppercase">
                <Filter className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                Program Review Filters
                {loading && (
                  <span className="font-mono-code ml-2 text-[11px] font-normal text-[var(--accent-terracotta)]">
                    Recalculating...
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)] uppercase">
                  Reporting Month
                </label>
                <select
                  value={filters.month}
                  onChange={(e) =>
                    void applyFilters({ ...filters, month: e.target.value })
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm font-medium"
                >
                  {dashboard.filterOptions.months.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value="all">All 3 Months (Jul–Sep)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)] uppercase">
                  District ({dashboard.filterOptions.districts.length})
                </label>
                <select
                  value={filters.district}
                  onChange={(e) =>
                    void applyFilters({
                      ...filters,
                      district: e.target.value,
                      block: "all",
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm font-medium"
                >
                  <option value="all">All Focus Districts</option>
                  {dashboard.filterOptions.districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)] uppercase">
                  Block ({availableBlocks.length})
                </label>
                <select
                  value={filters.block}
                  onChange={(e) =>
                    void applyFilters({ ...filters, block: e.target.value })
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm font-medium"
                >
                  <option value="all">All Blocks</option>
                  {availableBlocks.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)] uppercase">
                  Grade / Class
                </label>
                <select
                  value={filters.grade}
                  onChange={(e) =>
                    void applyFilters({
                      ...filters,
                      grade: e.target.value as GradeFilter,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm font-medium"
                >
                  <option value="all">Classes 6–8 (All)</option>
                  <option value="6">Class 6</option>
                  <option value="7">Class 7</option>
                  <option value="8">Class 8</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)] uppercase">
                  Subject
                </label>
                <select
                  value={filters.subject}
                  onChange={(e) =>
                    void applyFilters({
                      ...filters,
                      subject: e.target.value as SubjectFilter,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm font-medium"
                >
                  <option value="all">Science &amp; Math (All)</option>
                  <option value="Science">Science</option>
                  <option value="Math">Math</option>
                </select>
              </div>
            </div>
          </section>
        )}

        {/* TAB 1: PROGRAM INTELLIGENCE DASHBOARD */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* KPI Strip */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                    School Participation
                  </span>
                  <RiskBadge status={summary.indicators.participation.status} size="xs" />
                </div>
                <div className="font-display mt-2 text-3xl font-semibold tabular-nums">
                  {pct(summary.participationRate)}
                </div>
                <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                  <strong>{summary.participatingSchools.toLocaleString("en-IN")}</strong>{" "}
                  participating of{" "}
                  <strong>{summary.totalSchools.toLocaleString("en-IN")}</strong> total schools
                </div>
                <div className="mt-2.5">
                  <DeltaPill deltaPp={momMovements.participationRate.deltaPp} />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                    Evidence Submission
                  </span>
                  <RiskBadge status={summary.indicators.evidence.status} size="xs" />
                </div>
                <div className="font-display mt-2 text-3xl font-semibold tabular-nums">
                  {pct(summary.evidenceRate)}
                </div>
                <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                  <strong>{summary.evidenceSchools.toLocaleString("en-IN")}</strong> schools
                  submitted evidence
                </div>
                <div className="mt-2.5">
                  <DeltaPill deltaPp={momMovements.evidenceRate.deltaPp} />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                    PBL Attendance Rate
                  </span>
                  <RiskBadge status={summary.indicators.attendance.status} size="xs" />
                </div>
                <div className="font-display mt-2 text-3xl font-semibold tabular-nums">
                  {pct(summary.attendanceRate)}
                </div>
                <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                  <strong>{summary.totalAttendance.toLocaleString("en-IN")}</strong> attendance /{" "}
                  <strong>{summary.totalEnrollment.toLocaleString("en-IN")}</strong> enrolled
                </div>
                <div className="mt-2.5">
                  <DeltaPill deltaPp={momMovements.attendanceRate.deltaPp} />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                    Composite Risk Status
                  </span>
                  <RiskBadge status={summary.compositeRisk} size="xs" />
                </div>
                <div className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">
                  Driven by {summary.drivingIndicator}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {summary.riskExplanation}
                </p>
              </div>
            </section>

            {/* Deterministic Risk Explainer & School Risk Band Distribution */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[var(--accent-terracotta)]" />
                  <h2 className="font-display text-lg font-semibold">
                    Deterministic Risk Distribution (School Records)
                  </h2>
                </div>
                <div className="font-mono-code text-xs text-[var(--ink-muted)]">
                  Thresholds: On Track ≥75% · Behind 60–&lt;75% · At Risk 35–&lt;60% · Critical
                  &lt;35%
                </div>
              </div>

              {totalDistCount > 0 && (
                <div className="mt-3 space-y-2">
                  <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    {(
                      [
                        { tier: "On Track", color: "bg-[#1b7a4e]" },
                        { tier: "Behind", color: "bg-[#d49200]" },
                        { tier: "At Risk", color: "bg-[#c2511b]" },
                        { tier: "Critical", color: "bg-[#b81d2d]" },
                      ] as const
                    ).map((b) => {
                      const count = summary.riskDistribution[b.tier];
                      const w = (count / totalDistCount) * 100;
                      return (
                        <div
                          key={b.tier}
                          style={{ width: `${w}%` }}
                          className={`${b.color} transition-all`}
                          title={`${b.tier}: ${count} (${w.toFixed(1)}%)`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    {(["On Track", "Behind", "At Risk", "Critical"] as const).map((tier) => {
                      const cnt = summary.riskDistribution[tier];
                      return (
                        <div key={tier} className="flex items-center gap-1.5">
                          <RiskBadge status={tier} size="xs" />
                          <span className="font-mono-code font-semibold">
                            {cnt.toLocaleString("en-IN")}
                          </span>
                          <span className="text-[var(--ink-muted)]">
                            ({((cnt / totalDistCount) * 100).toFixed(1)}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Trend Chart + Grade & Subject Breakdown */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 lg:col-span-7">
                <h2 className="font-display text-lg font-semibold">
                  3-Month Implementation Trajectory
                </h2>
                <p className="mb-3 text-xs text-[var(--ink-muted)]">
                  July–September 2025 movement scoped to current District, Block, Grade, and
                  Subject filters.
                </p>
                <MonthlyTrendChart data={dashboard.monthlyTrend} />
              </div>

              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
                  <h3 className="font-display mb-3 text-base font-semibold">
                    Grade-Level Breakdown (Classes 6–8)
                  </h3>
                  <div className="space-y-2.5">
                    {dashboard.gradeBreakdown.map((g) => (
                      <div
                        key={g.grade}
                        className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold">{g.grade}</div>
                          <div className="text-[var(--ink-muted)]">
                            Part: {pct(g.participationRate)} · Enroll:{" "}
                            {g.enrollment.toLocaleString("en-IN")}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-code font-semibold">
                            {pct(g.attendanceRate)} att
                          </span>
                          <RiskBadge status={g.status} size="xs" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
                  <h3 className="font-display mb-3 text-base font-semibold">
                    Subject Attendance Comparison
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {dashboard.subjectBreakdown.map((s) => (
                      <div
                        key={s.subject}
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase">{s.subject}</span>
                          <RiskBadge status={s.status} size="xs" />
                        </div>
                        <div className="font-display mt-1.5 text-2xl font-semibold tabular-nums">
                          {pct(s.attendanceRate)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                          {s.taughtSchools.toLocaleString("en-IN")} active schools
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* District & Block Performance Explorer */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold">
                    District &amp; Block Performance Explorer
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Compare high-performing vs priority follow-up geographies. Click any row to
                    filter the entire dashboard.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setGeoMode("districts")}
                      className={`rounded-md px-3 py-1.5 ${
                        geoMode === "districts"
                          ? "bg-[var(--ink-primary)] text-white"
                          : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      Districts ({dashboard.districtPerformance.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setGeoMode("blocks")}
                      className={`rounded-md px-3 py-1.5 ${
                        geoMode === "blocks"
                          ? "bg-[var(--ink-primary)] text-white"
                          : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      Blocks ({dashboard.blockPerformance.length})
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={geoSearch}
                      onChange={(e) => setGeoSearch(e.target.value)}
                      placeholder={`Search ${geoMode}...`}
                      className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] py-1.5 pr-3 pl-8 text-xs"
                    />
                  </div>

                  <select
                    value={geoSort}
                    onChange={(e) => setGeoSort(e.target.value as "priority" | "best")}
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="priority">Sort: Needs Follow-Up First</option>
                    <option value="best">Sort: Highest Attendance First</option>
                  </select>
                </div>
              </div>

              {/* Side-by-side Top vs Priority Snapshot */}
              <div className="mb-5 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[#b6dfc6] bg-[#f4fbf6] p-3.5">
                  <div className="mb-2 text-xs font-bold text-[#145a3a] uppercase">
                    High-Performing {geoMode === "districts" ? "Districts" : "Blocks"}
                  </div>
                  <div className="space-y-1.5">
                    {(geoMode === "districts"
                      ? dashboard.topDistricts
                      : dashboard.topBlocks
                    )
                      .slice(0, 3)
                      .map((g) => (
                        <div
                          key={g.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {g.name}
                          </span>
                          <span className="font-mono-code text-[#145a3a]">
                            Att {pct(g.attendanceRate)} · Evid {pct(g.evidenceRate)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#f3c1ab] bg-[#fef5f0] p-3.5">
                  <div className="mb-2 text-xs font-bold text-[#b84414] uppercase">
                    Priority Follow-Up {geoMode === "districts" ? "Districts" : "Blocks"}
                  </div>
                  <div className="space-y-1.5">
                    {(geoMode === "districts"
                      ? dashboard.priorityDistricts
                      : dashboard.priorityBlocks
                    )
                      .slice(0, 3)
                      .map((g) => (
                        <div
                          key={g.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {g.name}
                          </span>
                          <span className="font-mono-code text-[#b84414]">
                            {g.compositeRisk} · Att {pct(g.attendanceRate)} · Evid{" "}
                            {pct(g.evidenceRate)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Geography Table */}
              <div className="max-h-96 overflow-auto rounded-lg border border-[var(--border-hairline)]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--bg-subtle)] text-[11px] text-[var(--ink-muted)] uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Geography</th>
                      <th className="px-3 py-2.5 text-right">Schools</th>
                      <th className="px-3 py-2.5 text-right">Participation</th>
                      <th className="px-3 py-2.5 text-right">Evidence</th>
                      <th className="px-3 py-2.5 text-right">Attendance</th>
                      <th className="px-3 py-2.5 text-right">Att MoM</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Deterministic Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] bg-white">
                    {displayedGeos.slice(0, 40).map((g) => (
                      <tr
                        key={g.name}
                        onClick={() => {
                          if (geoMode === "districts") {
                            void applyFilters({
                              ...filters,
                              district: g.name,
                              block: "all",
                            });
                          } else {
                            void applyFilters({
                              ...filters,
                              district: g.district ?? filters.district,
                              block: g.name,
                            });
                          }
                        }}
                        className="cursor-pointer transition hover:bg-[var(--bg-paper)]"
                      >
                        <td className="px-3 py-2.5 font-semibold text-[var(--ink-primary)]">
                          {g.name}
                        </td>
                        <td className="font-mono-code px-3 py-2.5 text-right">
                          {g.participatingSchools}/{g.totalSchools}
                        </td>
                        <td className="font-mono-code px-3 py-2.5 text-right">
                          {pct(g.participationRate)}
                        </td>
                        <td className="font-mono-code px-3 py-2.5 text-right">
                          {pct(g.evidenceRate)}
                        </td>
                        <td className="font-mono-code px-3 py-2.5 text-right font-semibold">
                          {pct(g.attendanceRate)}
                        </td>
                        <td className="font-mono-code px-3 py-2.5 text-right">
                          {g.momAttendanceDeltaPp === null ? (
                            <span className="text-[var(--ink-muted)]">—</span>
                          ) : (
                            <span
                              className={
                                g.momAttendanceDeltaPp >= 0
                                  ? "text-[#145a3a]"
                                  : "text-[#9c1826]"
                              }
                            >
                              {g.momAttendanceDeltaPp >= 0 ? "+" : ""}
                              {g.momAttendanceDeltaPp.toFixed(1)} pp
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <RiskBadge status={g.compositeRisk} size="xs" />
                        </td>
                        <td className="max-w-xs truncate px-3 py-2.5 text-[var(--ink-secondary)]" title={g.riskExplanation}>
                          {g.riskExplanation}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* School Records Audit Ledger */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold">
                    School-Level Response Audit (Sample of {dashboard.sampleSchools.length}{" "}
                    records)
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Traceable down to synthetic school codes and reported classes/subjects.
                  </p>
                </div>
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border border-[var(--border-hairline)]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--bg-subtle)] text-[11px] text-[var(--ink-muted)] uppercase">
                    <tr>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">School &amp; Block</th>
                      <th className="px-3 py-2">PBL</th>
                      <th className="px-3 py-2">Evidence</th>
                      <th className="px-3 py-2">Classes &amp; Subject</th>
                      <th className="px-3 py-2 text-right">Enroll</th>
                      <th className="px-3 py-2 text-right">Att</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] bg-white">
                    {dashboard.sampleSchools.map((s) => (
                      <tr key={`${s.schoolCode}-${s.block}`}>
                        <td className="font-mono-code px-3 py-2 text-[var(--ink-muted)]">
                          {s.schoolCode}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium">{s.schoolName}</div>
                          <div className="text-[11px] text-[var(--ink-muted)]">{s.block}</div>
                        </td>
                        <td className="px-3 py-2">{s.pblConducted ? "Yes" : "No"}</td>
                        <td className="px-3 py-2">{s.evidenceSubmitted ? "Yes" : "No"}</td>
                        <td className="px-3 py-2">
                          <div>{s.classesConducted}</div>
                          <div className="text-[11px] text-[var(--ink-muted)]">
                            {s.subjectTaught}
                          </div>
                        </td>
                        <td className="font-mono-code px-3 py-2 text-right">{s.enrollment}</td>
                        <td className="font-mono-code px-3 py-2 text-right">{s.attendance}</td>
                        <td className="font-mono-code px-3 py-2 text-right font-semibold">
                          {pct(s.attendanceRate)}
                        </td>
                        <td className="px-3 py-2">
                          <RiskBadge status={s.riskStatus} size="xs" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: REVIEW PREP & ACTIONS */}
        {activeTab === "review" && (
          <ReviewPrepPanel
            dashboard={dashboard}
            aiDisabled={aiDisabled}
            onActionUpdated={handleActionUpdated}
          />
        )}

        {/* TAB 3: GRANT REPORTING ASSISTANT */}
        {activeTab === "grant" && (
          <GrantReportingPanel initialGrant={initialGrant} aiDisabled={aiDisabled} />
        )}

        {/* TAB 4: DATA MODEL & RULES */}
        {activeTab === "methodology" && <MethodologyPanel />}
      </main>
    </div>
  );
}
