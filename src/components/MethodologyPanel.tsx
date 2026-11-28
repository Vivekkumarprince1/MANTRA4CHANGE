"use client";

export function MethodologyPanel() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold">
          Deterministic Program Intelligence Architecture
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          This system separates deterministic computation from optional narrative generation:
        </p>
        <div className="font-mono-code rounded-xl bg-[var(--bg-paper)] p-4 text-xs leading-relaxed text-[var(--accent-forest)]">
          Monthly CSVs (6,900 rows) + Grant CSVs
          <br />
          &nbsp;&nbsp;↳ Normalized into SQLite (`school_responses`, `grant_finance_lines`, `grant_performance`, `evidence_media`)
          <br />
          &nbsp;&nbsp;↳ Deterministic TypeScript Engine (Participation, Evidence, Attendance, MoM, Risk)
          <br />
          &nbsp;&nbsp;↳ Structured Insights JSON + Recommended Actions
          <br />
          &nbsp;&nbsp;↳ Narrative Layer (Optional LLM with citation validation OR 100% deterministic fallback)
        </div>

        <h3 className="pt-2 text-sm font-bold uppercase tracking-wide text-[var(--ink-muted)]">
          Core Metric Formulas
        </h3>
        <ul className="space-y-2 text-sm text-[var(--ink-secondary)]">
          <li>
            <strong>Participation %</strong> ={" "}
            <code className="font-mono-code text-xs">
              Participating Schools / Total Schools
            </code>
          </li>
          <li>
            <strong>Evidence Submission %</strong> ={" "}
            <code className="font-mono-code text-xs">
              Schools with Evidence &amp; PBL Conducted / Total Schools
            </code>
          </li>
          <li>
            <strong>Attendance % (All Subjects)</strong> ={" "}
            <code className="font-mono-code text-xs">
              Total Attendance / (2 × Total Enrollment)
            </code>{" "}
            — because each student has two PBL sessions (Science &amp; Math). Single-subject slices use{" "}
            <code className="font-mono-code text-xs">1 × Total Enrollment</code>.
          </li>
          <li>
            <strong>MoM Movement</strong> ={" "}
            <code className="font-mono-code text-xs">
              Current Month Rate − Previous Month Rate
            </code>{" "}
            (reported in percentage points, <code className="font-mono-code text-xs">pp</code>).
          </li>
        </ul>
      </div>

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold">
          Risk Thresholds & Survey Data Assumptions
        </h2>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg border border-[var(--risk-ontrack-border)] bg-[var(--risk-ontrack-bg)] p-3 text-[var(--risk-ontrack-fg)]">
            <strong>On Track:</strong> ≥ 75.0%
          </div>
          <div className="rounded-lg border border-[var(--risk-behind-border)] bg-[var(--risk-behind-bg)] p-3 text-[var(--risk-behind-fg)]">
            <strong>Behind:</strong> 60.0% to &lt; 75.0%
          </div>
          <div className="rounded-lg border border-[var(--risk-atrisk-border)] bg-[var(--risk-atrisk-bg)] p-3 text-[var(--risk-atrisk-fg)]">
            <strong>At Risk:</strong> 35.0% to &lt; 60.0%
          </div>
          <div className="rounded-lg border border-[var(--risk-critical-border)] bg-[var(--risk-critical-bg)] p-3 text-[var(--risk-critical-fg)]">
            <strong>Critical:</strong> &lt; 35.0%
          </div>
        </div>

        <h3 className="pt-2 text-sm font-bold uppercase tracking-wide text-[var(--ink-muted)]">
          Documented Data Assumptions
        </h3>
        <ul className="space-y-2 text-sm text-[var(--ink-secondary)]">
          <li>
            <strong>Composite Geography Risk:</strong> Evaluated as the worst tier across{" "}
            <em>Participation %</em>, <em>Evidence %</em>, and <em>Attendance %</em> — matching the
            grant performance dataset (e.g., Grant AA Sep 2025 has 93.5% completion and 78.8%
            evidence but 59.5% attendance, yielding <em>At Risk</em>).
          </li>
          <li>
            <strong>School-Level Risk:</strong> Evaluated directly on each school&apos;s attendance rate
            (0 mismatches across all 6,900 CSV rows).
          </li>
          <li>
            <strong>Noisy Survey Cross-Fields:</strong> Some survey rows select a single class or
            subject while still recording positive attendance in other class/subject columns. When
            filtering by Grade or Subject, both participation flags and grade/subject-specific
            attendance columns are scoped consistently.
          </li>
          <li>
            <strong>Synthetic Disclaimer:</strong> All school codes, districts, finance units,
            writeups, and media records are synthetic assessment data.
          </li>
        </ul>
      </div>
    </div>
  );
}
