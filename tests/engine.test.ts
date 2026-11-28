import { describe, expect, it } from "vitest";
import { classifyRate, explainRiskStatus, buildIndicatorClassification } from "../src/lib/risk";
import { getDashboardPayload } from "../src/lib/analytics";
import { getGrantReportPayload } from "../src/lib/grant";
import { generateGrantNarrative, generateProgramNarrative } from "../src/lib/narrative";

describe("Deterministic Risk Engine", () => {
  it("classifies threshold boundaries accurately", () => {
    expect(classifyRate(0.75)).toBe("On Track");
    expect(classifyRate(0.92)).toBe("On Track");
    expect(classifyRate(0.7499)).toBe("Behind");
    expect(classifyRate(0.6)).toBe("Behind");
    expect(classifyRate(0.5999)).toBe("At Risk");
    expect(classifyRate(0.35)).toBe("At Risk");
    expect(classifyRate(0.3499)).toBe("Critical");
    expect(classifyRate(0)).toBe("Critical");
  });

  it("explains composite risk using the worst indicator", () => {
    const result = explainRiskStatus({
      participation: buildIndicatorClassification(0.935),
      evidence: buildIndicatorClassification(0.788),
      attendance: buildIndicatorClassification(0.595),
    });

    expect(result.compositeRisk).toBe("At Risk");
    expect(result.drivingIndicator).toBe("Attendance");
    expect(result.riskExplanation).toContain("At Risk driven by Attendance");
    expect(result.riskExplanation).toContain("On Track:");
    expect(result.riskExplanation).toContain("Participation (93.5%)");
    expect(result.riskExplanation).toContain("Evidence Submission (78.8%)");
  });
});

describe("Program Intelligence Analytics (Seeded DB)", () => {
  it("aggregates all 2,300 schools per month and computes MoM movements", async () => {
    const sep = await getDashboardPayload({
      month: "2025-09",
      district: "all",
      block: "all",
      grade: "all",
      subject: "all",
    });

    expect(sep.summary.totalSchools).toBe(2300);
    expect(sep.summary.participatingSchools).toBeGreaterThan(2000);
    expect(sep.monthlyTrend).toHaveLength(3);
    expect(sep.momMovements.attendanceRate.previousMonth).toBe("2025-08");
    expect(sep.momMovements.attendanceRate.deltaPp).not.toBeNull();
    expect(sep.districtPerformance.length).toBe(38);
    expect(sep.recommendedActions.length).toBe(5);
  });

  it("updates metrics when filtering by district, grade, and subject", async () => {
    const allSep = await getDashboardPayload({ month: "2025-09" });
    const distASciClass6 = await getDashboardPayload({
      month: "2025-09",
      district: "District A",
      grade: "6",
      subject: "Science",
    });

    expect(distASciClass6.summary.totalSchools).toBeLessThan(allSep.summary.totalSchools);
    expect(distASciClass6.summary.expectedStudentSessions).toBe(
      distASciClass6.summary.totalEnrollment
    );
  });
});

describe("Grant Reconciliation & AI-Disabled Narrative Fallback", () => {
  it("reconciles GRANT_AA_2025 July 2025 metrics identically with primary CSV rows", async () => {
    const grant = await getGrantReportPayload("GRANT_AA_2025", "2025-07");

    expect(grant.performance.sampled_school_records).toBe(661);
    expect(grant.reconciledFromPrimary.totalSchools).toBe(661);
    expect(grant.reconciledFromPrimary.participatingSchools).toBe(515);
    expect(grant.reconciledFromPrimary.evidenceSchools).toBe(341);
    expect(grant.reconciledFromPrimary.totalEnrollment).toBe(115517);
    expect(grant.reconciledFromPrimary.totalAttendance).toBe(103997);
    expect(grant.financeLines).toHaveLength(5);
    expect(grant.evidenceMedia.length).toBeGreaterThan(0);
  });

  it("produces grounded grant and program narratives with AI disabled", async () => {
    const grant = await getGrantReportPayload("GRANT_AA_2025", "2025-09");
    const grantNarrative = await generateGrantNarrative(grant, { disableAi: true });

    expect(grantNarrative.mode).toBe("deterministic");
    expect(grantNarrative.aiDisabled).toBe(true);
    expect(grantNarrative.traceability.validationPassed).toBe(true);
    expect(grantNarrative.narrative).toContain("93.5%");
    expect(grantNarrative.narrative).toContain("MEDIA_AA_01");

    const dash = await getDashboardPayload({ month: "2025-09" });
    const progNarrative = await generateProgramNarrative(dash, { disableAi: true });
    expect(progNarrative.mode).toBe("deterministic");
    expect(progNarrative.traceability.factsUsed.length).toBeGreaterThanOrEqual(4);
  });

  it("uses Google Gemini when GEMINI_API_KEY is configured and validates citations", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = "test-gemini-key";

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "Learning Support Grant AA achieved 93.5% PBL completion, 78.8% evidence submission, 59.5% attendance, and 80.2% budget utilization. Cited evidence: [MEDIA_AA_01], [NEWS_AA_01].",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    try {
      const grant = await getGrantReportPayload("GRANT_AA_2025", "2025-09");
      const res = await generateGrantNarrative(grant, { disableAi: false });
      expect(res.mode).toBe("ai");
      expect(res.provider).toContain("Google Gemini");
      expect(res.traceability.validationPassed).toBe(true);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
