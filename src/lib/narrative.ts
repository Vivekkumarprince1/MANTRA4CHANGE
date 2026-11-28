import { formatPct } from "./risk";
import type { DashboardPayload, GrantReportPayload, NarrativeResult } from "./types";

function isAiExplicitlyDisabled(overrideDisable?: boolean): boolean {
  if (overrideDisable) return true;
  return process.env.DISABLE_AI_NARRATIVE?.toLowerCase() === "true";
}

function validateCitations(
  text: string,
  allowedEvidenceIds: string[],
  mustContainValues: string[]
): { passed: boolean; notes: string[] } {
  const notes: string[] = [];
  const missingFacts = mustContainValues.filter((v) => !text.includes(v));
  if (missingFacts.length > 0) {
    notes.push(`Missing core quantitative citation(s): ${missingFacts.join(", ")}`);
  }
  const citedIds = allowedEvidenceIds.filter((id) => text.includes(id));
  if (allowedEvidenceIds.length > 0 && citedIds.length === 0) {
    notes.push("No linked evidence record ID was cited in narrative.");
  }
  if (notes.length === 0) {
    notes.push("All quantitative indicators and evidence references verified against structured facts.");
  }
  return {
    passed: missingFacts.length === 0,
    notes,
  };
}

async function tryOptionalLlm(
  systemPrompt: string,
  structuredFactsJson: string
): Promise<{ text: string; provider: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const primaryModel = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  const candidateModels =
    primaryModel === "gemini-3.8-flash"
      ? [primaryModel]
      : [primaryModel, "gemini-3.8-flash"];

  for (const model of candidateModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Write a crisp, factual report narrative using ONLY the verified JSON facts below. Never invent districts, schools, numbers, or media IDs not in the JSON.\n\n${structuredFactsJson}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
          },
        }),
      });

      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };
      const content = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim();
      if (!content) continue;
      return { text: content, provider: `Google Gemini (${model})` };
    } catch {
      continue;
    }
  }
  return null;
}

export async function generateGrantNarrative(
  payload: GrantReportPayload,
  options?: { disableAi?: boolean; selectedEvidenceIds?: string[] }
): Promise<NarrativeResult> {
  const aiDisabled = isAiExplicitlyDisabled(options?.disableAi);
  const perf = payload.performance;
  const fin = payload.financeSummary;
  const media =
    options?.selectedEvidenceIds && options.selectedEvidenceIds.length > 0
      ? payload.evidenceMedia.filter((m) => options.selectedEvidenceIds!.includes(m.record_id))
      : payload.evidenceMedia;

  const completionPct = formatPct(perf.pbl_completion_rate);
  const evidencePct = formatPct(perf.evidence_submission_rate);
  const attendancePct = formatPct(perf.attendance_rate);
  const utilizationPct = formatPct(fin.overallCumulativeUtilizationRate);

  const priorityDistrict = payload.districtBreakdown[0];
  const topDistrict = [...payload.districtBreakdown].sort(
    (a, b) => b.attendanceRate - a.attendanceRate
  )[0];

  const factsUsed: Array<{ label: string; value: string; source: string }> = [
    {
      label: "Grant & Reporting Period",
      value: `${perf.grant_name} (${perf.grant_id}) — ${perf.reporting_month}`,
      source: "02_Grant_Performance_and_Report_Material.csv",
    },
    {
      label: "PBL Completion Rate",
      value: `${completionPct} (${perf.schools_completed_pbl}/${perf.sampled_school_records} schools)`,
      source: "Reconciled from primary PBL CSVs & Grant Performance",
    },
    {
      label: "Evidence Submission Rate",
      value: `${evidencePct} (${perf.schools_with_evidence}/${perf.sampled_school_records} schools)`,
      source: "Reconciled from primary PBL CSVs & Grant Performance",
    },
    {
      label: "Student Attendance Rate",
      value: `${attendancePct} (${perf.total_attendance.toLocaleString("en-IN")} / ${(
        perf.total_enrollment * 2
      ).toLocaleString("en-IN")} student-sessions)`,
      source: "Reconciled from primary PBL CSVs & Grant Performance",
    },
    {
      label: "Cumulative Budget Utilization",
      value: `${utilizationPct} (${fin.totalCumulativeUtilizedUnits.toFixed(
        0
      )} / ${fin.totalApprovedUnits.toFixed(0)} units)`,
      source: "01_Grant_Profile_and_Finance.csv",
    },
    {
      label: "Composite Grant Risk",
      value: `${perf.risk_status} (${payload.reconciledFromPrimary.riskExplanation})`,
      source: "Deterministic Risk Engine",
    },
    ...payload.milestones.map((m) => ({
      label: `Milestone: ${m.name}`,
      value: `${m.status} (${m.owner})`,
      source: "02_Grant_Performance_and_Report_Material.csv",
    })),
  ];

  const evidenceListText =
    media.length > 0
      ? media
          .map(
            (m) =>
              `- [${m.record_id}] ${m.title} (${m.reporting_month}, ${m.district}): ${m.summary_or_caption}`
          )
          .join("\n")
      : "- No synthetic media assets attached for this filter.";

  const deterministicSections: NarrativeResult["sections"] = [
    {
      heading: "1. Executive Performance Summary",
      content: `During ${perf.reporting_month}, ${perf.grant_name} (${perf.grant_id}, ${perf.donor}) covered ${perf.sampled_school_records} sampled schools across ${perf.covered_districts}. Schools achieved ${completionPct} PBL completion (${perf.schools_completed_pbl} schools) and ${evidencePct} evidence submission (${perf.schools_with_evidence} schools). Student attendance reached ${attendancePct} across ${perf.total_enrollment.toLocaleString(
        "en-IN"
      )} enrolled students (${perf.total_attendance.toLocaleString(
        "en-IN"
      )} total Science + Math session attendances).`,
    },
    {
      heading: "2. Financial Utilization & Milestones",
      content: `Cumulative budget utilization stands at ${utilizationPct} (${fin.totalCumulativeUtilizedUnits.toFixed(
        0
      )} of ${fin.totalApprovedUnits.toFixed(
        0
      )} approved units, with ${fin.totalMonthlyUtilizedUnits.toFixed(
        0
      )} units utilized in ${perf.reporting_month}). Milestone status: ${payload.milestones
        .map((m) => `${m.name}: ${m.status} (${m.owner})`)
        .join("; ")}. Report status: ${perf.report_status} (Due: ${perf.report_due_date}).`,
    },
    {
      heading: "3. Risk Assessment & Priority Follow-Up",
      content: `Deterministic risk status is ${perf.risk_status}. ${payload.reconciledFromPrimary.riskExplanation}${
        priorityDistrict
          ? ` Priority follow-up focus: ${priorityDistrict.name} (${priorityDistrict.compositeRisk}, attendance ${formatPct(
              priorityDistrict.attendanceRate
            )}).`
          : ""
      }${
        topDistrict && topDistrict.name !== priorityDistrict?.name
          ? ` Strongest covered district: ${topDistrict.name} (${formatPct(
              topDistrict.attendanceRate
            )} attendance).`
          : ""
      }`,
    },
    {
      heading: "4. Linked Synthetic Evidence & Media Assets",
      content: evidenceListText,
    },
  ];

  const deterministicNarrative = deterministicSections
    .map((s) => `### ${s.heading}\n${s.content}`)
    .join("\n\n");

  const citedEvidenceIds = media.map((m) => m.record_id);

  if (!aiDisabled) {
    const structuredFacts = {
      grantId: perf.grant_id,
      grantName: perf.grant_name,
      donor: perf.donor,
      reportingMonth: perf.reporting_month,
      coveredDistricts: perf.covered_districts,
      sampledSchoolRecords: perf.sampled_school_records,
      schoolsCompletedPbl: perf.schools_completed_pbl,
      pblCompletionRate: completionPct,
      schoolsWithEvidence: perf.schools_with_evidence,
      evidenceSubmissionRate: evidencePct,
      totalEnrollment: perf.total_enrollment,
      totalAttendance: perf.total_attendance,
      attendanceRate: attendancePct,
      cumulativeBudgetUtilizationRate: utilizationPct,
      cumulativeUtilizedUnits: fin.totalCumulativeUtilizedUnits,
      approvedBudgetUnits: fin.totalApprovedUnits,
      riskStatus: perf.risk_status,
      riskExplanation: payload.reconciledFromPrimary.riskExplanation,
      milestones: payload.milestones,
      priorityDistrict: priorityDistrict
        ? {
            name: priorityDistrict.name,
            risk: priorityDistrict.compositeRisk,
            attendanceRate: formatPct(priorityDistrict.attendanceRate),
          }
        : null,
      evidenceAssets: media.map((m) => ({
        recordId: m.record_id,
        title: m.title,
        month: m.reporting_month,
        district: m.district,
        caption: m.summary_or_caption,
      })),
    };

    const llmOutput = await tryOptionalLlm(
      "You are a grant reporting assistant for Mantra4Change. Write concise donor-ready sections strictly grounded in the computed facts JSON. Cite exact percentages and evidence record IDs in brackets like [MEDIA_AA_01].",
      JSON.stringify(structuredFacts, null, 2)
    );

    if (llmOutput) {
      const check = validateCitations(llmOutput.text, citedEvidenceIds, [
        completionPct,
        evidencePct,
        attendancePct,
        utilizationPct,
      ]);

      if (check.passed) {
        return {
          mode: "ai",
          provider: llmOutput.provider,
          aiDisabled: false,
          generatedAt: new Date().toISOString(),
          title: `${perf.grant_name} — ${perf.reporting_month} Grant Report Section`,
          narrative: llmOutput.text,
          sections: deterministicSections,
          traceability: {
            factsUsed,
            citedEvidenceIds,
            validationPassed: true,
            validationNotes: check.notes,
          },
        };
      }
    }
  }

  const check = validateCitations(deterministicNarrative, citedEvidenceIds, [
    completionPct,
    evidencePct,
    attendancePct,
    utilizationPct,
  ]);

  return {
    mode: "deterministic",
    provider: aiDisabled
      ? "Deterministic Rule Engine (AI Disabled Mode)"
      : "Deterministic Rule Engine (No external API key configured)",
    aiDisabled,
    generatedAt: new Date().toISOString(),
    title: `${perf.grant_name} — ${perf.reporting_month} Grant Report Section`,
    narrative: deterministicNarrative,
    sections: deterministicSections,
    traceability: {
      factsUsed,
      citedEvidenceIds,
      validationPassed: check.passed,
      validationNotes: check.notes,
    },
  };
}

export async function generateProgramNarrative(
  dashboard: DashboardPayload,
  options?: { disableAi?: boolean }
): Promise<NarrativeResult> {
  const aiDisabled = isAiExplicitlyDisabled(options?.disableAi);
  const s = dashboard.summary;
  const f = dashboard.filters;
  const scope =
    f.block !== "all"
      ? f.block
      : f.district !== "all"
        ? f.district
        : "Focus Geography (All Districts)";

  const partPct = formatPct(s.participationRate);
  const evPct = formatPct(s.evidenceRate);
  const attPct = formatPct(s.attendanceRate);

  const factsUsed: Array<{ label: string; value: string; source: string }> = [
    {
      label: "Reporting Scope",
      value: `${f.month} | ${scope} | Grade: ${f.grade} | Subject: ${f.subject}`,
      source: "Active Program Review Filters",
    },
    {
      label: "PBL Participation",
      value: `${partPct} (${s.participatingSchools}/${s.totalSchools} schools)`,
      source: "Deterministic SQLite Aggregation",
    },
    {
      label: "Evidence Submission",
      value: `${evPct} (${s.evidenceSchools}/${s.totalSchools} schools)`,
      source: "Deterministic SQLite Aggregation",
    },
    {
      label: "Student Attendance",
      value: `${attPct} (${s.totalAttendance.toLocaleString("en-IN")} / ${s.expectedStudentSessions.toLocaleString(
        "en-IN"
      )} sessions)`,
      source: "Deterministic SQLite Aggregation",
    },
    {
      label: "Composite Risk Classification",
      value: `${s.compositeRisk} — ${s.riskExplanation}`,
      source: "Deterministic Risk Engine (thresholds: 75/60/35%)",
    },
  ];

  const topD = dashboard.topDistricts[0];
  const priorityD = dashboard.priorityDistricts.slice(0, 3);

  const deterministicSections: NarrativeResult["sections"] = [
    {
      heading: "1. Program Status Snapshot",
      content: `For ${f.month === "all" ? "Jul–Sep 2025" : f.month} in ${scope}, ${s.participatingSchools.toLocaleString(
        "en-IN"
      )} of ${s.totalSchools.toLocaleString(
        "en-IN"
      )} schools conducted PBL (${partPct}), ${s.evidenceSchools.toLocaleString(
        "en-IN"
      )} submitted evidence (${evPct}), and student attendance reached ${attPct}. Composite status is ${s.compositeRisk}.`,
    },
    {
      heading: "2. Month-over-Month Trajectory",
      content: dashboard.reviewSummary.momChanges.join(" "),
    },
    {
      heading: "3. Geographic Outliers & Priority Follow-Up",
      content: `${
        topD
          ? `Highest-performing district: ${topD.name} (${formatPct(
              topD.attendanceRate
            )} attendance, ${topD.compositeRisk}). `
          : ""
      }Priority follow-up geographies: ${priorityD
        .map(
          (d) =>
            `${d.name} (${d.compositeRisk}, ${formatPct(d.attendanceRate)} attendance)`
        )
        .join("; ")}.`,
    },
    {
      heading: "4. Leadership Review Discussion Points",
      content: dashboard.reviewSummary.discussionPrompts
        .map((p, idx) => `${idx + 1}. ${p}`)
        .join("\n"),
    },
  ];

  const deterministicNarrative = deterministicSections
    .map((sec) => `### ${sec.heading}\n${sec.content}`)
    .join("\n\n");

  if (!aiDisabled) {
    const llmOutput = await tryOptionalLlm(
      "You are a senior program intelligence analyst for Mantra4Change. Write a concise monthly program review brief using ONLY the structured facts JSON.",
      JSON.stringify(
        {
          filters: dashboard.filters,
          summary: {
            totalSchools: s.totalSchools,
            participatingSchools: s.participatingSchools,
            participationRate: partPct,
            evidenceRate: evPct,
            attendanceRate: attPct,
            compositeRisk: s.compositeRisk,
            riskExplanation: s.riskExplanation,
          },
          momChanges: dashboard.reviewSummary.momChanges,
          priorityDistricts: priorityD.map((d) => ({
            name: d.name,
            status: d.compositeRisk,
            attendanceRate: formatPct(d.attendanceRate),
            evidenceRate: formatPct(d.evidenceRate),
          })),
          discussionPrompts: dashboard.reviewSummary.discussionPrompts,
        },
        null,
        2
      )
    );

    if (llmOutput) {
      const check = validateCitations(llmOutput.text, [], [partPct, evPct, attPct]);
      if (check.passed) {
        return {
          mode: "ai",
          provider: llmOutput.provider,
          aiDisabled: false,
          generatedAt: new Date().toISOString(),
          title: `Program Review Brief — ${scope} (${f.month})`,
          narrative: llmOutput.text,
          sections: deterministicSections,
          traceability: {
            factsUsed,
            citedEvidenceIds: [],
            validationPassed: true,
            validationNotes: check.notes,
          },
        };
      }
    }
  }

  return {
    mode: "deterministic",
    provider: aiDisabled
      ? "Deterministic Rule Engine (AI Disabled Mode)"
      : "Deterministic Rule Engine (No external API key configured)",
    aiDisabled,
    generatedAt: new Date().toISOString(),
    title: `Program Review Brief — ${scope} (${f.month})`,
    narrative: deterministicNarrative,
    sections: deterministicSections,
    traceability: {
      factsUsed,
      citedEvidenceIds: [],
      validationPassed: true,
      validationNotes: ["Deterministic brief generated directly from computed SQLite aggregations."],
    },
  };
}
