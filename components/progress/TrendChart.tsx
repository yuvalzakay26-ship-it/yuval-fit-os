"use client";

import { useState } from "react";
import { chartTicks, stepSelection } from "@/lib/chart";
import type { TrendBucket, TrendMetric, TrendStep } from "@/lib/progress-trends";

const WIDTH = 340;
const HEIGHT = 168;
const PLOT = { left: 4, right: 294, top: 10, bottom: 140 };
const WEEKDAYS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];

function axisLabel(iso: string, step: TrendStep): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (step === "day") return WEEKDAYS[new Date(year, month - 1, day).getDay()];
  if (step === "week") return `${day}.${month}`;
  return step === "month" ? `${month}.${String(year).slice(2)}` : String(year);
}

/** One metric over time: bars for counts, a line for volume. */
export function TrendChart({
  buckets,
  metric,
  step,
  color,
  name,
  describe,
}: {
  buckets: TrendBucket[];
  metric: TrendMetric;
  step: TrendStep;
  color: string;
  /** Accessible name. */
  name: string;
  describe: (bucket: TrendBucket) => { value: string; when: string };
}) {
  const [picked, setPicked] = useState<number | null>(null);
  // Days without data can't be selected, and are not drawn as zero.
  const tracked = buckets.flatMap((b, i) => (b.state === "tracked" ? [i] : []));
  const lastIndex = tracked.length - 1;
  const at = Math.min(picked ?? lastIndex, lastIndex);
  const selected = tracked[at];
  const bucket = buckets[selected];
  const text = describe(bucket);

  const ticks = chartTicks(0, Math.max(...tracked.map((i) => buckets[i][metric])), metric !== "volumeKg");
  const high = ticks[ticks.length - 1];
  const band = (PLOT.right - PLOT.left) / buckets.length;
  // RTL like the rest of the app: the past is on the right.
  const x = (i: number) => PLOT.right - (i + 0.5) * band;
  const y = (value: number) => PLOT.bottom - (value / high) * (PLOT.bottom - PLOT.top);
  const barWidth = Math.min(24, Math.max(2, band * 0.62));
  const labelEvery = Math.ceil(buckets.length / (step === "day" ? 7 : 5));
  const dot = (i: number) => `${x(i)},${y(buckets[i][metric])}`;
  // The current period isn't over: its segment is dashed, not a drop.
  const solid = buckets[tracked[lastIndex]].open ? tracked.slice(0, -1) : tracked;

  const pickNearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * WIDTH;
    let nearest = 0;
    tracked.forEach((bucketIndex, i) => {
      if (Math.abs(x(bucketIndex) - px) < Math.abs(x(tracked[nearest]) - px)) nearest = i;
    });
    setPicked(nearest);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const next = stepSelection(e.key, at, lastIndex);
    if (next === null) return;
    e.preventDefault();
    setPicked(next);
  };

  return (
    <div>
      <p
        data-testid="trend-value"
        className="flex flex-wrap items-baseline justify-between gap-x-3 text-[12.5px] tabular-nums text-muted"
      >
        <span className="text-[15px] font-extrabold text-foreground">{text.value}</span>
        <span>{text.when}</span>
      </p>
      <svg
        data-testid="trend-chart"
        data-kind={metric === "volumeKg" ? "line" : "bar"}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={1}
        aria-valuemax={tracked.length}
        aria-valuenow={at + 1}
        aria-valuetext={`${text.when}: ${text.value}`}
        onPointerDown={pickNearest}
        onPointerMove={pickNearest}
        onKeyDown={onKeyDown}
        style={{ direction: "ltr", touchAction: "pan-y" }}
        className="mt-1.5 block w-full cursor-pointer select-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
      >
        <rect
          x={x(selected) - Math.max(band, 8) / 2}
          y={PLOT.top - 6}
          width={Math.max(band, 8)}
          height={PLOT.bottom - PLOT.top + 6}
          rx={6}
          fill="var(--border)"
          opacity={0.6}
        />
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PLOT.left}
              x2={PLOT.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 0 ? "var(--border-strong)" : "var(--border)"}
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

        {metric === "volumeKg" ? (
          <>
            {solid.length > 1 && (
              <polyline
                points={solid.map(dot).join(" ")}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {solid.length > 0 && solid.length < tracked.length && (
              <polyline
                points={tracked.slice(-2).map(dot).join(" ")}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeDasharray="4 4"
              />
            )}
            {tracked.map((i) =>
              i === selected || tracked.length <= 24 ? (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(buckets[i][metric])}
                  r={i === selected ? 6 : 4}
                  fill={color}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              ) : null,
            )}
          </>
        ) : (
          tracked.map((i) => {
            const height = PLOT.bottom - y(buckets[i][metric]);
            if (height <= 0) return null;
            const left = x(i) - barWidth / 2;
            const r = Math.min(4, barWidth / 2, height);
            return (
              <path
                key={i}
                fill={color}
                d={`M${left},${PLOT.bottom}v${r - height}q0,${-r} ${r},${-r}h${barWidth - 2 * r}q${r},0 ${r},${r}v${height - r}z`}
              />
            );
          })
        )}

        {buckets.map((b, i) =>
          i % labelEvery === 0 ? (
            <text
              key={b.start}
              x={x(i)}
              y={HEIGHT - 10}
              textAnchor="middle"
              fill={i === selected ? "var(--foreground)" : "var(--muted)"}
              className="text-[10.5px] tabular-nums"
            >
              {axisLabel(b.start, step)}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
