"use client";

import type { RiskTier } from "@/lib/types";

const STYLES: Record<
  RiskTier | string,
  { bg: string; fg: string; border: string; dot: string }
> = {
  "On Track": {
    bg: "bg-[var(--risk-ontrack-bg)]",
    fg: "text-[var(--risk-ontrack-fg)]",
    border: "border-[var(--risk-ontrack-border)]",
    dot: "bg-[#1b7a4e]",
  },
  Behind: {
    bg: "bg-[var(--risk-behind-bg)]",
    fg: "text-[var(--risk-behind-fg)]",
    border: "border-[var(--risk-behind-border)]",
    dot: "bg-[#b87600]",
  },
  "At Risk": {
    bg: "bg-[var(--risk-atrisk-bg)]",
    fg: "text-[var(--risk-atrisk-fg)]",
    border: "border-[var(--risk-atrisk-border)]",
    dot: "bg-[#c2511b]",
  },
  Critical: {
    bg: "bg-[var(--risk-critical-bg)]",
    fg: "text-[var(--risk-critical-fg)]",
    border: "border-[var(--risk-critical-border)]",
    dot: "bg-[#b81d2d]",
  },
};

export function RiskBadge({
  status,
  size = "sm",
}: {
  status: RiskTier | string;
  size?: "xs" | "sm" | "md";
}) {
  const s = STYLES[status] ?? STYLES["At Risk"];
  const sizeClass =
    size === "xs"
      ? "px-2 py-0.5 text-[11px]"
      : size === "md"
        ? "px-3 py-1 text-xs"
        : "px-2.5 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${s.bg} ${s.fg} ${s.border} ${sizeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}
