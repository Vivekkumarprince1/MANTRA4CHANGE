"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Newspaper,
  Printer,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { EvidenceMediaRecord, GrantReportPayload, NarrativeResult } from "@/lib/types";
import { RiskBadge } from "./RiskBadge";

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

export function GrantReportingPanel({
  initialGrant,
  aiDisabled,
}: {
  initialGrant: GrantReportPayload;
  aiDisabled: boolean;
}) {
  const [grantData, setGrantData] = useState<GrantReportPayload>(initialGrant);
  const [selectedGrantId, setSelectedGrantId] = useState(initialGrant.selectedGrantId);
  const [selectedMonth, setSelectedMonth] = useState(initialGrant.selectedMonth);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>(
    initialGrant.evidenceMedia.map((m) => m.record_id)
  );
  const [loadingGrant, setLoadingGrant] = useState(false);

  const [narrative, setNarrative] = useState<NarrativeResult | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<EvidenceMediaRecord | null>(null);

  async function fetchGrant(grantId: string, month: string) {
    setLoadingGrant(true);
    try {
      const res = await fetch(
        `/api/grant?grantId=${encodeURIComponent(grantId)}&month=${encodeURIComponent(month)}`
      );
      if (!res.ok) throw new Error("Failed to load grant");
      const data = (await res.json()) as GrantReportPayload;
      setGrantData(data);
      const ids = data.evidenceMedia.map((m) => m.record_id);
      setSelectedMediaIds(ids);
      setNarrative(null);
    } finally {
      setLoadingGrant(false);
    }
  }

  async function handleGenerateReport(
    grantIdOverride?: string,
    monthOverride?: string,
    mediaOverride?: string[]
  ) {
    setGenerating(true);
    try {
      const res = await fetch("/api/narrative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "grant",
          grantId: grantIdOverride ?? selectedGrantId,
          month: monthOverride ?? selectedMonth,
          disableAi: aiDisabled,
          selectedEvidenceIds: mediaOverride ?? selectedMediaIds,
        }),
      });
      if (!res.ok) throw new Error("Failed to generate report");
      const result = (await res.json()) as NarrativeResult;
      setNarrative(result);
    } finally {
      setGenerating(false);
    }
  }

  useEffect(() => {
    void handleGenerateReport(
      initialGrant.selectedGrantId,
      initialGrant.selectedMonth,
      initialGrant.evidenceMedia.map((m) => m.record_id)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiDisabled]);

  const toggleMedia = (id: string) => {
    setSelectedMediaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const perf = grantData.performance;
  const fin = grantData.financeSummary;

  const exportMarkdown = narrative
    ? `# ${narrative.title}\n\n_Mode: ${narrative.provider} | Generated: ${narrative.generatedAt}_\n\n${narrative.narrative}\n\n## Verified Source Facts\n${narrative.traceability.factsUsed
        .map((f) => `- **${f.label}**: ${f.value} _(${f.source})_`)
        .join("\n")}`
    : "";

  const handleCopy = async () => {
    if (!exportMarkdown) return;
    await navigator.clipboard.writeText(exportMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadMd = () => {
    if (!exportMarkdown) return;
    const blob = new Blob([exportMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedGrantId}_${selectedMonth}_Report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Selection Bar */}
      <div className="no-print rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                Grant & Donor
              </label>
              <select
                value={selectedGrantId}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedGrantId(next);
                  void fetchGrant(next, selectedMonth).then(() =>
                    handleGenerateReport(next, selectedMonth)
                  );
                }}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
              >
                {grantData.options.grants.map((g) => (
                  <option key={g.grantId} value={g.grantId}>
                    {g.grantName} ({g.donor})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                Reporting Month
              </label>
              <select
                value={selectedMonth}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedMonth(next);
                  void fetchGrant(selectedGrantId, next).then(() =>
                    handleGenerateReport(selectedGrantId, next)
                  );
                }}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
              >
                {grantData.options.months.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
              <span className="font-semibold">Covered Districts:</span> {perf.covered_districts}
            </div>
          </div>

          <button
            onClick={() => void handleGenerateReport()}
            disabled={generating || loadingGrant}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-forest)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {generating
              ? "Assembling Report..."
              : aiDisabled
                ? "Generate Deterministic Report"
                : "Generate Grounded Grant Section"}
          </button>
        </div>
      </div>

      {/* Deterministic Grant Fact Panel */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
          <div className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
            PBL Completion
          </div>
          <div className="font-display mt-1 text-3xl font-semibold tabular-nums">
            {pct(perf.pbl_completion_rate)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-secondary)]">
            {perf.schools_completed_pbl} / {perf.sampled_school_records} sampled schools
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
          <div className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
            Evidence Submission
          </div>
          <div className="font-display mt-1 text-3xl font-semibold tabular-nums">
            {pct(perf.evidence_submission_rate)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-secondary)]">
            {perf.schools_with_evidence} / {perf.sampled_school_records} schools submitted
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
          <div className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
            Student Attendance
          </div>
          <div className="font-display mt-1 text-3xl font-semibold tabular-nums">
            {pct(perf.attendance_rate)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-secondary)]">
            {perf.total_attendance.toLocaleString("en-IN")} /{" "}
            {(perf.total_enrollment * 2).toLocaleString("en-IN")} sessions
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
              Budget Utilization
            </span>
            <RiskBadge status={perf.risk_status} size="xs" />
          </div>
          <div className="font-display mt-1 text-3xl font-semibold tabular-nums">
            {pct(fin.overallCumulativeUtilizationRate)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-secondary)]">
            {fin.totalCumulativeUtilizedUnits.toFixed(0)} / {fin.totalApprovedUnits.toFixed(0)}{" "}
            approved units
          </div>
        </div>
      </div>

      {/* Primary Data Live Reconciliation Proof & Milestones */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold">
                Finance Utilization by Budget Line
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Synthetic budget units for {perf.grant_name} ({selectedMonth})
              </p>
            </div>
            <span className="font-mono-code rounded bg-[var(--bg-subtle)] px-2 py-1 text-xs">
              Due: {perf.report_due_date}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--ink-muted)] uppercase">
                  <th className="py-2 pr-3">Budget Line</th>
                  <th className="py-2 pr-3 text-right">Approved</th>
                  <th className="py-2 pr-3 text-right">Monthly</th>
                  <th className="py-2 pr-3 text-right">Cumulative</th>
                  <th className="py-2 pr-3 text-right">Util %</th>
                  <th className="py-2">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {grantData.financeLines.map((line) => (
                  <tr key={line.id}>
                    <td className="py-2.5 pr-3 font-medium">{line.budget_line}</td>
                    <td className="font-mono-code py-2.5 pr-3 text-right">
                      {line.approved_budget_units}
                    </td>
                    <td className="font-mono-code py-2.5 pr-3 text-right">
                      {line.monthly_utilized_units}
                    </td>
                    <td className="font-mono-code py-2.5 pr-3 text-right">
                      {line.cumulative_utilized_units}
                    </td>
                    <td className="font-mono-code py-2.5 pr-3 text-right font-semibold">
                      {pct(line.cumulative_utilization_rate)}
                    </td>
                    <td className="py-2.5 text-xs text-[var(--ink-muted)]">{line.finance_note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {/* Milestones */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
            <h3 className="font-display mb-3 text-lg font-semibold">
              Milestones & Report Status
            </h3>
            <div className="mb-3 flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs">
              <span className="font-semibold text-[var(--ink-secondary)]">Report Status</span>
              <span className="font-semibold text-[var(--ink-primary)]">{perf.report_status}</span>
            </div>
            <div className="space-y-2">
              {grantData.milestones.map((m, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[var(--ink-primary)]">{m.name}</div>
                    <div className="text-[var(--ink-muted)]">Owner: {m.owner}</div>
                  </div>
                  <RiskBadge
                    status={m.status === "Completed" ? "On Track" : m.status}
                    size="xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Primary CSV Reconciliation Proof */}
          <div className="rounded-xl border border-[#b6dfc6] bg-[#f3fbf6] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#145a3a] uppercase">
              <ShieldCheck className="h-4 w-4" />
              Live Primary CSV Reconciliation
            </div>
            <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
              Cross-checked directly against raw{" "}
              <code className="font-mono-code">school_responses</code> for{" "}
              {perf.covered_districts} ({selectedMonth}):{" "}
              <strong>
                {grantData.reconciledFromPrimary.participatingSchools}/
                {grantData.reconciledFromPrimary.totalSchools}
              </strong>{" "}
              completed ({pct(grantData.reconciledFromPrimary.participationRate)}),{" "}
              <strong>{pct(grantData.reconciledFromPrimary.evidenceRate)}</strong> evidence,{" "}
              <strong>{pct(grantData.reconciledFromPrimary.attendanceRate)}</strong> attendance.
            </p>
            <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
              {grantData.reconciledFromPrimary.riskExplanation}
            </p>
          </div>
        </div>
      </div>

      {/* Linked Synthetic Evidence & Media Assets */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold">
              Linked Synthetic Evidence & Media Assets
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Select which verified synthetic evidence records to cite in the generated grant section.
              Click any thumbnail to inspect full image.
            </p>
          </div>
          <span className="font-mono-code text-xs text-[var(--ink-muted)]">
            {selectedMediaIds.length} / {grantData.evidenceMedia.length} selected for citation
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {grantData.evidenceMedia.map((m) => {
            const checked = selectedMediaIds.includes(m.record_id);
            return (
              <div
                key={m.record_id}
                className={`flex flex-col overflow-hidden rounded-xl border transition ${
                  checked
                    ? "border-[var(--accent-forest)] bg-[#f9fcf9]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-paper)] opacity-75"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setLightboxMedia(m)}
                  className="group relative h-44 w-full overflow-hidden bg-[#eae5dc] text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.public_url}
                    alt={m.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="font-mono-code absolute top-2 left-2 rounded bg-black/75 px-2 py-0.5 text-[11px] text-white">
                    {m.record_id}
                  </span>
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-white/90 px-2 py-0.5 text-[11px] font-medium text-[var(--ink-primary)]">
                    {m.record_type === "news_clipping" ? (
                      <Newspaper className="h-3 w-3" />
                    ) : (
                      <ImageIcon className="h-3 w-3" />
                    )}
                    {m.reporting_month}
                  </span>
                </button>

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-[var(--ink-primary)]">{m.title}</h4>
                      <span className="text-[11px] text-[var(--ink-muted)]">{m.district}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {m.summary_or_caption}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5">
                    <span className="text-[10px] text-[var(--ink-muted)]">{m.usage_note}</span>
                    <label className="no-print ml-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--accent-forest)]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMedia(m.record_id)}
                        className="h-4 w-4 accent-[var(--accent-forest)]"
                      />
                      Cite
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Report-Ready Grant Section + Traceability Panel */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[var(--accent-terracotta)]" />
                <h3 className="font-display text-lg font-semibold">
                  Report-Ready Grant Section
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Mode:{" "}
                <span className="font-semibold text-[var(--ink-primary)]">
                  {narrative?.provider ?? "Ready to generate"}
                </span>
              </p>
            </div>

            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!narrative}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#145a3a]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy Markdown"}
              </button>
              <button
                type="button"
                onClick={handleDownloadMd}
                disabled={!narrative}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                <Download className="h-3.5 w-3.5" />
                Export .md
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </button>
            </div>
          </div>

          {narrative ? (
            <div className="space-y-4">
              {narrative.mode === "ai" ? (
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-primary)]">
                  {narrative.narrative}
                </div>
              ) : (
                narrative.sections.map((sec) => (
                  <div key={sec.heading} className="space-y-1">
                    <h4 className="text-sm font-bold text-[var(--accent-forest)]">
                      {sec.heading}
                    </h4>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {sec.content}
                    </p>
                  </div>
                ))
              )}

              <div className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-paper)] p-3 text-xs text-[var(--ink-muted)]">
                <strong>Baseline CSV Draft Reference:</strong> {perf.draft_report_text}
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-[var(--ink-muted)]">
              Loading report narrative...
            </div>
          )}
        </div>

        {/* Source Facts Traceability Ledger */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 lg:col-span-5">
          <h3 className="font-display text-lg font-semibold">
            Source Facts & Citation Traceability
          </h3>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Separation of computed deterministic facts from generated report prose.
          </p>

          {narrative && (
            <div className="mt-3 space-y-3">
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  narrative.traceability.validationPassed
                    ? "border-[#b6dfc6] bg-[#e6f4ec] text-[#145a3a]"
                    : "border-[#f2d48c] bg-[#fef5df] text-[#8c5a00]"
                }`}
              >
                <strong>Grounding Check:</strong>{" "}
                {narrative.traceability.validationNotes.join(" ")}
              </div>

              <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
                {narrative.traceability.factsUsed.map((fact, idx) => (
                  <div key={idx} className="p-2.5 text-xs">
                    <div className="font-semibold text-[var(--ink-primary)]">{fact.label}</div>
                    <div className="font-mono-code mt-0.5 text-[var(--accent-forest)]">
                      {fact.value}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      Source: {fact.source}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-1 text-xs font-semibold text-[var(--ink-muted)] uppercase">
                  Cited Evidence IDs
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {narrative.traceability.citedEvidenceIds.length > 0 ? (
                    narrative.traceability.citedEvidenceIds.map((id) => (
                      <span
                        key={id}
                        className="font-mono-code rounded border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-0.5 text-xs"
                      >
                        {id}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[var(--ink-muted)]">None selected</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="max-h-[90vh] max-w-3xl overflow-auto rounded-2xl bg-white p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <span className="font-mono-code mr-2 rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-xs">
                  {lightboxMedia.record_id}
                </span>
                <span className="font-semibold">{lightboxMedia.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="rounded-lg p-1 hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxMedia.public_url}
              alt={lightboxMedia.title}
              className="max-h-[65vh] w-full rounded-lg object-contain"
            />
            <p className="mt-3 text-sm text-[var(--ink-secondary)]">
              {lightboxMedia.summary_or_caption}
            </p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">{lightboxMedia.usage_note}</p>
          </div>
        </div>
      )}
    </div>
  );
}
