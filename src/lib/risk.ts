import type { IndicatorClassification, RiskTier } from "./types";

export const RISK_THRESHOLDS = {
  ON_TRACK_MIN: 0.75,
  BEHIND_MIN: 0.60,
  AT_RISK_MIN: 0.35,
} as const;

export const RISK_SEVERITY: Record<RiskTier, number> = {
  "On Track": 0,
  Behind: 1,
  "At Risk": 2,
  Critical: 3,
};

export function classifyRate(rate: number): RiskTier {
  if (rate >= RISK_THRESHOLDS.ON_TRACK_MIN) return "On Track";
  if (rate >= RISK_THRESHOLDS.BEHIND_MIN) return "Behind";
  if (rate >= RISK_THRESHOLDS.AT_RISK_MIN) return "At Risk";
  return "Critical";
}

export function buildIndicatorClassification(rate: number): IndicatorClassification {
  const clamped = Math.max(0, Math.min(1, rate));
  const status = classifyRate(clamped);
  const gapToOnTrackPp =
    clamped >= RISK_THRESHOLDS.ON_TRACK_MIN
      ? 0
      : Number(((RISK_THRESHOLDS.ON_TRACK_MIN - clamped) * 100).toFixed(1));
  return {
    rate: clamped,
    status,
    gapToOnTrackPp,
  };
}

export function worstRiskTier(tiers: RiskTier[]): RiskTier {
  return tiers.reduce<RiskTier>(
    (worst, current) => (RISK_SEVERITY[current] > RISK_SEVERITY[worst] ? current : worst),
    "On Track"
  );
}

export function formatPct(rate: number, decimals = 1): string {
  return `${(rate * 100).toFixed(decimals)}%`;
}

export function explainRiskStatus(params: {
  participation: IndicatorClassification;
  evidence: IndicatorClassification;
  attendance: IndicatorClassification;
}): {
  compositeRisk: RiskTier;
  drivingIndicator: "Participation" | "Evidence Submission" | "Attendance";
  riskExplanation: string;
} {
  const entries: Array<{
    name: "Participation" | "Evidence Submission" | "Attendance";
    info: IndicatorClassification;
  }> = [
    { name: "Participation", info: params.participation },
    { name: "Evidence Submission", info: params.evidence },
    { name: "Attendance", info: params.attendance },
  ];

  // Pick the worst severity; break ties by lowest rate.
  entries.sort((a, b) => {
    const sevDiff = RISK_SEVERITY[b.info.status] - RISK_SEVERITY[a.info.status];
    if (sevDiff !== 0) return sevDiff;
    return a.info.rate - b.info.rate;
  });

  const worst = entries[0];
  const compositeRisk = worst.info.status;

  if (compositeRisk === "On Track") {
    return {
      compositeRisk,
      drivingIndicator: worst.name,
      riskExplanation: `All core indicators meet or exceed the 75.0% On Track threshold (Participation ${formatPct(
        params.participation.rate
      )}, Evidence ${formatPct(params.evidence.rate)}, Attendance ${formatPct(
        params.attendance.rate
      )}).`,
    };
  }

  const lagging = entries
    .filter((e) => e.info.status !== "On Track")
    .map((e) => `${e.name} (${formatPct(e.info.rate)}, -${e.info.gapToOnTrackPp.toFixed(1)} pp vs 75% target)`);

  const onTrack = entries
    .filter((e) => e.info.status === "On Track")
    .map((e) => `${e.name} (${formatPct(e.info.rate)})`);

  const onTrackSuffix = onTrack.length > 0 ? ` On Track: ${onTrack.join(", ")}.` : "";

  return {
    compositeRisk,
    drivingIndicator: worst.name,
    riskExplanation: `${compositeRisk} driven by ${worst.name} at ${formatPct(
      worst.info.rate
    )}. Below target: ${lagging.join("; ")}.${onTrackSuffix}`,
  };
}
