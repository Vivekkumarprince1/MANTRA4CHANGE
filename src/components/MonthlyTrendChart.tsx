"use client";

import { useState } from "react";
import type { MonthlyTrendPoint } from "@/lib/types";

export function MonthlyTrendChart({ data }: { data: MonthlyTrendPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-[var(--ink-muted)]">
        No trend data available for this slice.
      </div>
    );
  }

  const width = 620;
  const height = 240;
  const pad = { top: 20, right: 24, bottom: 36, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xPos = (i: number) =>
    data.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW;
  const yPos = (rate: number) => pad.top + (1 - Math.max(0, Math.min(1, rate))) * plotH;

  const series = [
    {
      key: "participationRate" as const,
      label: "Participation %",
      color: "#1b4d3e",
    },
    {
      key: "evidenceRate" as const,
      label: "Evidence %",
      color: "#c25e28",
    },
    {
      key: "attendanceRate" as const,
      label: "Attendance %",
      color: "#2b6cb0",
    },
  ];

  const makePath = (key: "participationRate" | "evidenceRate" | "attendanceRate") =>
    data
      .map((d, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yPos(d[key]).toFixed(1)}`)
      .join(" ");

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
            <span className="w-4 border-t border-dashed border-[#1b7a4e]" />
            75% On Track target
          </span>
        </div>
        {activePoint && (
          <div className="font-mono-code rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)]">
            {activePoint.label}: Part {(activePoint.participationRate * 100).toFixed(1)}% · Evid{" "}
            {(activePoint.evidenceRate * 100).toFixed(1)}% · Att{" "}
            {(activePoint.attendanceRate * 100).toFixed(1)}%
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="3-Month PBL KPI Trend"
      >
        {/* Horizontal gridlines */}
        {[0, 0.25, 0.35, 0.6, 0.75, 1].map((tick) => {
          const y = yPos(tick);
          const isThreshold = tick === 0.75 || tick === 0.6 || tick === 0.35;
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke={
                  tick === 0.75
                    ? "#1b7a4e"
                    : tick === 0.6
                      ? "#b87600"
                      : tick === 0.35
                        ? "#b81d2d"
                        : "#e2dcd0"
                }
                strokeWidth={isThreshold ? 1.2 : 1}
                strokeDasharray={isThreshold ? "4 4" : undefined}
                opacity={isThreshold ? 0.55 : 0.8}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#66736c] text-[10px]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {Math.round(tick * 100)}%
              </text>
            </g>
          );
        })}

        {/* Lines */}
        {series.map((s) => (
          <path
            key={s.key}
            d={makePath(s.key)}
            fill="none"
            stroke={s.color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Points & Hover Hitboxes */}
        {data.map((d, i) => {
          const cx = xPos(i);
          return (
            <g
              key={d.month}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <line
                x1={cx}
                x2={cx}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke={hoveredIdx === i ? "#14241e" : "transparent"}
                strokeWidth={1}
                strokeDasharray="2 2"
                opacity={0.35}
              />
              {series.map((s) => (
                <circle
                  key={s.key}
                  cx={cx}
                  cy={yPos(d[s.key])}
                  r={hoveredIdx === i ? 5.5 : 4}
                  fill="#ffffff"
                  stroke={s.color}
                  strokeWidth={2.5}
                />
              ))}
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-[#3f4f48] text-[11px] font-medium"
              >
                {d.label}
              </text>
              <rect
                x={cx - 45}
                y={pad.top}
                width={90}
                height={plotH + 24}
                fill="transparent"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
