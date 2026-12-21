"use client";

import { useState } from "react";
import type { WeightPoint } from "@/lib/exercise-history";
import { formatHebrewDate, formatSet } from "@/lib/utils";

const WIDTH = 340;
const HEIGHT = 170;
const PLOT = { left: 10, right: 298, top: 12, bottom: 142 };

const dayNumber = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

function shortDate(iso: string, withYear: boolean): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}.${month}${withYear ? `.${String(year).slice(2)}` : ""}`;
}

/** Round gridline values that enclose the data, three to five of them. */
function weightTicks(min: number, max: number): number[] {
  const span = Math.max(max - min, 2);
  const base = 10 ** Math.floor(Math.log10(span / 2));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * base).find((s) => span / s <= 3) ?? span;
  const first = Math.max(0, Math.floor(min / step) - (min === max ? 1 : 0));
  const last = Math.max(Math.ceil(max / step), first + 2);
  return Array.from({ length: last - first + 1 }, (_, i) => +((first + i) * step).toFixed(2));
}

/** Heaviest completed set per training day. The set list below it is its table view. */
export function WeightChart({ points, color }: { points: WeightPoint[]; color: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const lastIndex = points.length - 1;
  const selected = Math.min(picked ?? lastIndex, lastIndex);
  const point = points[selected];

  const first = dayNumber(points[0].date);
  const days = dayNumber(points[lastIndex].date) - first;
  // RTL like the rest of the app: the past is on the right.
  const x = (p: WeightPoint) =>
    days === 0
      ? (PLOT.left + PLOT.right) / 2
      : PLOT.right - 8 - ((dayNumber(p.date) - first) / days) * (PLOT.right - PLOT.left - 16);
  const weights = points.map((p) => p.weightKg);
  const ticks = weightTicks(Math.min(...weights), Math.max(...weights));
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const y = (kg: number) =>
    PLOT.bottom - ((kg - low) / (high - low)) * (PLOT.bottom - PLOT.top);

  const withYear = points[0].date.slice(0, 4) !== points[lastIndex].date.slice(0, 4);
  const label = `${formatHebrewDate(point.date)} ${point.date.slice(0, 4)}: ${formatSet(point)}`;

  const pickNearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * WIDTH;
    let nearest = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p) - at) < Math.abs(x(points[nearest]) - at)) nearest = i;
    });
    setPicked(nearest);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const next =
      e.key === "ArrowLeft" || e.key === "ArrowUp"
        ? selected + 1
        : e.key === "ArrowRight" || e.key === "ArrowDown"
          ? selected - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? lastIndex
              : null;
    if (next === null) return;
    e.preventDefault();
    setPicked(Math.max(0, Math.min(lastIndex, next)));
  };

  return (
    <div>
      <p data-testid="weight-chart-value" className="text-[13px] text-muted">
        <span className="block text-[20px] font-extrabold tabular-nums text-foreground">
          {formatSet(point)}
        </span>
        {formatHebrewDate(point.date)} {point.date.slice(0, 4)}
      </p>
      <svg
        data-testid="weight-chart"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="slider"
        tabIndex={0}
        aria-label="התקדמות במשקל, לפי תאריך"
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={selected + 1}
        aria-valuetext={label}
        onPointerDown={pickNearest}
        onPointerMove={pickNearest}
        onKeyDown={onKeyDown}
        // Numbers only, so LTR text anchoring.
        style={{ direction: "ltr", touchAction: "pan-y" }}
        className="mt-2 block w-full cursor-pointer select-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
      >
        {ticks.map((kg) => (
          <g key={kg}>
            <line
              x1={PLOT.left}
              x2={PLOT.right}
              y1={y(kg)}
              y2={y(kg)}
              stroke="var(--border)"
            />
            <text
              x={PLOT.right + 8}
              y={y(kg) + 4}
              fill="var(--muted)"
              className="text-[11px] tabular-nums"
            >
              {kg}
            </text>
          </g>
        ))}
        <line
          x1={x(point)}
          x2={x(point)}
          y1={PLOT.top}
          y2={PLOT.bottom}
          stroke="var(--border-strong)"
        />
        <polyline
          points={points.map((p) => `${x(p)},${y(p.weightKg)}`).join(" ")}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p, i) =>
          // Past a couple of dozen days, dots would only smear the line.
          i === selected || points.length <= 24 ? (
            <circle
              key={p.date}
              cx={x(p)}
              cy={y(p.weightKg)}
              r={i === selected ? 6 : 4}
              fill={color}
              stroke="var(--surface)"
              strokeWidth={2}
            />
          ) : null,
        )}
        {(days === 0 ? [points[0]] : [points[0], points[lastIndex]]).map((p, i) => (
          <text
            key={p.date}
            x={days === 0 ? x(p) : i === 0 ? PLOT.right : PLOT.left}
            y={HEIGHT - 8}
            textAnchor={days === 0 ? "middle" : i === 0 ? "end" : "start"}
            fill="var(--muted)"
            className="text-[11px] tabular-nums"
          >
            {shortDate(p.date, withYear)}
          </text>
        ))}
      </svg>
    </div>
  );
}
