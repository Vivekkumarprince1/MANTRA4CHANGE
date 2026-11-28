"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  MessageSquareText,
  Printer,
  Sparkles,
} from "lucide-react";
import type { DashboardPayload, NarrativeResult, RecommendedAction } from "@/lib/types";

export function ReviewPrepPanel({
  dashboard,
  aiDisabled,
  onActionUpdated,
}: {
  dashboard: DashboardPayload;
  aiDisabled: boolean;
  onActionUpdated: (updated: RecommendedAction) => void;
}) {
  const [narrative, setNarrative] = useState<NarrativeResult | null>(null);
  const [loadingNarrative, setLoadingNarrative] = useState(false);
  const [copied, setCopied] = useState(false);
  const [updatingActionId, setUpdatingActionId] = useState<string | null>(null);

  async function generateBrief() {
    setLoadingNarrative(true);
    try {
      const res = await fetch("/api/narrative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "program",
          month: dashboard.filters.month,
          district: dashboard.filters.district,
          block: dashboard.filters.block,
          grade: dashboard.filters.grade,
          subject: dashboard.filters.subject,
          disableAi: aiDisabled,
        }),
      });
      if (!res.ok) throw new Error("Failed to generate program brief");
      const data = (await res.json()) as NarrativeResult;
      setNarrative(data);
    } finally {
      setLoadingNarrative(false);
    }
  }

  useEffect(() => {
    void generateBrief();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dashboard.filters.month,
    dashboard.filters.district,
    dashboard.filters.block,
    dashboard.filters.grade,
    dashboard.filters.subject,
    aiDisabled,
  ]);

  const exportMarkdown = narrative
    ? `# ${narrative.title}\n\n_Mode: ${narrative.provider}_\n\n${narrative.narrative}\n\n## Recommended Next Actions\n${dashboard.recommendedActions
        .map(
          (a) =>
            `- **[${a.priority}] ${a.title}** (${a.status}) — Owner: ${a.owner}, Due: ${a.dueDate}, Linked: ${a.linkedMetric} (${a.linkedValue}%)`
        )
        .join("\n")}`
    : "";

  const handleCopy = async () => {
    if (!exportMarkdown) return;
    await navigator.clipboard.writeText(exportMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!exportMarkdown) return;
    const blob = new Blob([exportMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Program_Review_Brief_${dashboard.filters.month}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStatusChange = async (
    actionId: string,
    nextStatus: RecommendedAction["status"]
  ) => {
    setUpdatingActionId(actionId);
    try {
      const res = await fetch("/api/actions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: actionId, status: nextStatus }),
      });
      if (res.ok) {
        const data = (await res.json()) as { action: RecommendedAction };
        onActionUpdated(data.action);
      }
    } finally {
      setUpdatingActionId(null);
    }
  };

  const { reviewSummary } = dashboard;

  return (
    <div className="space-y-6">
      {/* Structured Monthly Review Summary (Tier 2 #1) */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <span className="text-xs font-semibold tracking-wider text-[var(--accent-terracotta)] uppercase">
              Leadership Review Preparation
            </span>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--ink-primary)]">
              {reviewSummary.headline}
            </h2>
          </div>

          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!narrative}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#145a3a]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied Brief" : "Copy Markdown"}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!narrative}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export .md
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-xl bg-[var(--bg-paper)] p-4">
            <h3 className="mb-2 text-xs font-bold tracking-wide text-[#145a3a] uppercase">
              Key Achievements
            </h3>
            <ul className="space-y-1.5 text-sm text-[var(--ink-secondary)]">
              {reviewSummary.achievements.map((item, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1b7a4e]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-[var(--bg-paper)] p-4">
            <h3 className="mb-2 text-xs font-bold tracking-wide text-[var(--ink-primary)] uppercase">
              Month-over-Month Changes
            </h3>
            <ul className="space-y-1.5 text-sm text-[var(--ink-secondary)]">
              {reviewSummary.momChanges.map((item, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-forest)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-[#fdf3ee] p-4">
            <h3 className="mb-2 text-xs font-bold tracking-wide text-[#b84414] uppercase">
              Deterministic Risks & Gaps
            </h3>
            <ul className="space-y-1.5 text-sm text-[var(--ink-secondary)]">
              {reviewSummary.riskHighlights.map((item, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c2511b]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-[var(--bg-paper)] p-4">
            <h3 className="mb-2 text-xs font-bold tracking-wide text-[var(--ink-primary)] uppercase">
              Priority Follow-Up Geographies & Discussion Prompts
            </h3>
            <ul className="mb-3 space-y-1 text-xs text-[var(--ink-secondary)]">
              {reviewSummary.priorityGeographies.map((g, idx) => (
                <li key={idx} className="font-mono-code">
                  • {g}
                </li>
              ))}
            </ul>
            <div className="border-t border-[var(--border-hairline)] pt-2.5">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-terracotta)]">
                <MessageSquareText className="h-3.5 w-3.5" />
                Meeting Discussion Prompts
              </div>
              <ol className="space-y-1 text-xs text-[var(--ink-secondary)]">
                {reviewSummary.discussionPrompts.map((p, idx) => (
                  <li key={idx}>
                    {idx + 1}. {p}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>

      {/* Program Reporting Assistant (Tier 2 #2) + Traceability */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
            <div>
              <h3 className="font-display text-lg font-semibold">
                Program Reporting Narrative
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Generated from deterministic slice insights ({narrative?.provider ?? "..."})
              </p>
            </div>
            <button
              type="button"
              onClick={() => void generateBrief()}
              disabled={loadingNarrative}
              className="no-print inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-forest)] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loadingNarrative ? "Regenerating..." : "Regenerate"}
            </button>
          </div>

          {narrative ? (
            <div className="space-y-3">
              {narrative.mode === "ai" ? (
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-primary)]">
                  {narrative.narrative}
                </div>
              ) : (
                narrative.sections.map((sec) => (
                  <div key={sec.heading}>
                    <h4 className="text-sm font-bold text-[var(--accent-forest)]">
                      {sec.heading}
                    </h4>
                    <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {sec.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : (
            <p className="text-sm text-[var(--ink-muted)]">Generating brief...</p>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 lg:col-span-5">
          <h3 className="font-display mb-2 text-lg font-semibold">
            Facts Used in Narrative
          </h3>
          <p className="mb-3 text-xs text-[var(--ink-muted)]">
            Traceability audit for the currently selected program filters.
          </p>
          <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
            {narrative?.traceability.factsUsed.map((f, idx) => (
              <div key={idx} className="p-2.5 text-xs">
                <div className="font-semibold text-[var(--ink-primary)]">{f.label}</div>
                <div className="font-mono-code mt-0.5 text-[var(--accent-forest)]">{f.value}</div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{f.source}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tier 3: Recommended Actions Tracker */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[var(--accent-terracotta)]" />
            <div>
              <h3 className="font-display text-lg font-semibold">
                Recommended Next Actions (Gap-Linked)
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Deterministically generated from district, block, grade, subject, and evidence gaps. Status persists to SQLite.
              </p>
            </div>
          </div>
          <span className="font-mono-code rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs">
            {dashboard.recommendedActions.filter((a) => a.status === "Resolved").length} /{" "}
            {dashboard.recommendedActions.length} resolved
          </span>
        </div>

        <div className="space-y-3">
          {dashboard.recommendedActions.map((act) => (
            <div
              key={act.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-paper)] p-4"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      act.priority.startsWith("P0")
                        ? "bg-[var(--risk-critical-bg)] text-[var(--risk-critical-fg)]"
                        : act.priority.startsWith("P1")
                          ? "bg-[var(--risk-atrisk-bg)] text-[var(--risk-atrisk-fg)]"
                          : "bg-[var(--risk-behind-bg)] text-[var(--risk-behind-fg)]"
                    }`}
                  >
                    {act.priority}
                  </span>
                  <span className="font-mono-code rounded bg-white px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]">
                    {act.scopeLabel}
                  </span>
                  <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                    Linked: {act.linkedMetric} ({act.linkedValue}%)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                  {act.status === "Resolved" && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b7a4e]" />
                  )}
                  <span>{act.title}</span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">{act.rationale}</p>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Owner: <strong>{act.owner}</strong> · Due: <strong>{act.dueDate}</strong>
                </div>
              </div>

              <div className="no-print">
                <select
                  value={act.status}
                  disabled={updatingActionId === act.id}
                  onChange={(e) =>
                    void handleStatusChange(
                      act.id,
                      e.target.value as RecommendedAction["status"]
                    )
                  }
                  className="rounded-lg border border-[var(--border-strong)] bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
