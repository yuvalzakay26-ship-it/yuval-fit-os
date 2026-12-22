"use client";

import { useId, useState } from "react";
import { monotoneSegments, stepSelection } from "@/lib/chart";

const WIDTH = 340;
const HEIGHT = 168;
const PLOT = { left: 4, right: 294, top: 10, bottom: 140 };
const INSET = 8;
/** Past a couple of dozen points, dots would only smear the line. */
const MAX_DOTS = 24;

export interface AreaPoint {
  /** 0 = oldest edge, 1 = newest edge. */
  position: number;
  value: number;
  /** No data between this point and the one before it, so they are not connected. */
  gap?: boolean;
  /** The period isn't over yet: its segment is dashed. */
  open?: boolean;
  tooltip: { value: string; when: string };
}

/** One series over time. Without a neighbour a point stays a dot: no line, no area. */
export function AreaChart({
  points,
  ticks,
  labels,
  color,
  name,
  testId,
}: {
  points: AreaPoint[];
  /** Gridline values, lowest first. */
  ticks: number[];
  labels: Array<{ position: number; text: string }>;
  color: string;
  /** Accessible name. */
  name: string;
  testId: string;
}) {
  const gradient = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const lastIndex = points.length - 1;
  const selected = Math.min(picked ?? lastIndex, lastIndex);
  const current = points[selected];

  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  // RTL like the rest of the app: the past is on the right.
  const x = (position: number) =>
    PLOT.right - INSET - position * (PLOT.right - PLOT.left - 2 * INSET);
  const y = (value: number) =>
    PLOT.bottom - ((value - low) / (high - low)) * (PLOT.bottom - PLOT.top);

  const runs: AreaPoint[][] = [];
  for (const point of points) {
    if (runs.length === 0 || point.gap) runs.push([]);
    runs[runs.length - 1].push(point);
  }
  const isolated = new Set(runs.filter((run) => run.length === 1).map(([point]) => point));

  const pickNearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * WIDTH;
    let nearest = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.position) - at) < Math.abs(x(points[nearest].position) - at)) nearest = i;
    });
    setPicked(nearest);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const next = stepSelection(e.key, selected, lastIndex);
    if (next === null) return;
    e.preventDefault();
    setPicked(next);
  };

  const cx = x(current.position);
  const percent = (cx / WIDTH) * 100;

  return (
    <div className="relative pt-[50px]">
      {/* Follows the point sideways, above the plot so it never hides data. Shifting by
          the same percentage keeps it inside the card at both ends. */}
      <div
        data-testid={`${testId}-value`}
        style={{ left: `${percent}%`, transform: `translateX(-${percent}%)` }}
        className="pointer-events-none absolute top-0 whitespace-nowrap rounded-xl border border-border-strong bg-surface-raised px-2.5 py-1 text-center text-[11.5px] leading-snug tabular-nums text-muted shadow-soft"
      >
        <span className="block text-[14px] font-extrabold text-foreground">
          {current.tooltip.value}
        </span>
        {current.tooltip.when}
      </div>
      <svg
        data-testid={testId}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={selected + 1}
        aria-valuetext={`${current.tooltip.when}: ${current.tooltip.value}`}
        onPointerDown={pickNearest}
        onPointerMove={pickNearest}
        onKeyDown={onKeyDown}
        // Numbers only, so LTR text anchoring.
        style={{ direction: "ltr", touchAction: "pan-y" }}
        className="block w-full cursor-pointer select-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
      >
        <defs>
          <linearGradient
            id={gradient}
            gradientUnits="userSpaceOnUse"
            x1={0}
            x2={0}
            y1={PLOT.top}
            y2={PLOT.bottom}
          >
            <stop offset="0" stopColor={color} stopOpacity={0.32} />
            <stop offset="1" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>

        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PLOT.left}
              x2={PLOT.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === low ? "var(--border-strong)" : "var(--border)"}
            />
            <text
              x={PLOT.right + 6}
              y={y(tick) + 4}
              fill="var(--muted)"
              className="text-[10.5px] tabular-nums"
            >
              {tick.toLocaleString("en-US")}
            </text>
          </g>
        ))}

        <line x1={cx} x2={cx} y1={0} y2={PLOT.bottom} stroke={color} strokeOpacity={0.45} />

        {runs
          .filter((run) => run.length > 1)
          .map((run) => {
            const xy = run.map((p): [number, number] => [x(p.position), y(p.value)]);
            const segments = monotoneSegments(xy);
            const start = `M${xy[0]}`;
            const end = xy.length - 1;
            const dashed = run[end].open;
            const solid = dashed ? segments.slice(0, -1) : segments;
            const line = {
              fill: "none",
              stroke: color,
              strokeWidth: 2.25,
              strokeLinecap: "round",
              strokeLinejoin: "round",
            } as const;
            return (
              <g key={run[0].position}>
                <path
                  data-part="area"
                  fill={`url(#${gradient})`}
                  d={`${start}${segments.join("")}V${PLOT.bottom}H${xy[0][0]}Z`}
                />
                {solid.length > 0 && <path data-part="line" {...line} d={start + solid.join("")} />}
                {dashed && (
                  <path
                    data-part="line"
                    {...line}
                    strokeDasharray="3 5"
                    d={`M${xy[end - 1]}${segments[end - 1]}`}
                  />
                )}
              </g>
            );
          })}

        {points.map((p, i) =>
          i === selected || points.length <= MAX_DOTS || isolated.has(p) ? (
            <circle
              key={p.position}
              cx={x(p.position)}
              cy={y(p.value)}
              r={i === selected ? 6 : 3.5}
              fill={i === selected ? color : "var(--surface)"}
              stroke={i === selected ? "var(--surface)" : color}
              strokeWidth={2}
            />
          ) : null,
        )}

        {labels.map(({ position, text }) => (
          <text
            key={position}
            x={x(position)}
            y={HEIGHT - 10}
            textAnchor={position === 0 ? "end" : position === 1 ? "start" : "middle"}
            fill={position === current.position ? "var(--foreground)" : "var(--muted)"}
            className="text-[10.5px] tabular-nums"
          >
            {text}
          </text>
        ))}
      </svg>
    </div>
  );
}
