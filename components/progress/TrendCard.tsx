"use client";

import { useState } from "react";
import type { WorkoutSession } from "@/lib/fitness-types";
import {
  progressTrend,
  type ProgressRange,
  type TrendBucket,
  type TrendMetric,
} from "@/lib/progress-trends";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { TrendChart } from "./TrendChart";

const RANGES: Array<{ value: ProgressRange; label: string }> = [
  { value: "week", label: "שבוע" },
  { value: "month", label: "חודש" },
  { value: "3m", label: "3 חודשים" },
  { value: "all", label: "הכל" },
];

const METRICS: Array<{ value: TrendMetric; label: string }> = [
  { value: "workouts", label: "אימונים" },
  { value: "sets", label: "סטים שבוצעו" },
  { value: "volumeKg", label: 'נפח (ק"ג)' },
];

const num = (n: number) => n.toLocaleString("en-US");

function metricText(metric: TrendMetric, n: number): string {
  if (metric === "workouts") return n === 1 ? "אימון אחד" : `${num(n)} אימונים`;
  if (metric === "sets") return n === 1 ? "סט אחד" : `${num(n)} סטים`;
  return `${num(n)} ק"ג`;
}

function dayMonth(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}.${month}${year === new Date().getFullYear() ? "" : `.${year}`}`;
}

const span = ({ start, end }: { start: string; end: string }) =>
  start === end ? dayMonth(start) : `${dayMonth(start)} – ${dayMonth(end)}`;

/** Counts change by a number, volume by a percentage. Null when there is no base. */
function deltaText(metric: TrendMetric, now: number, before: number): string | null {
  if (metric === "volumeKg" && before === 0) return null;
  const change =
    metric === "volumeKg" ? Math.round(((now - before) / before) * 100) : now - before;
  const unit = metric === "volumeKg" ? "%" : "";
  return `${change > 0 ? "+" : change < 0 ? "−" : ""}${num(Math.abs(change))}${unit}`;
}

/** Workouts, completed sets and volume over a chosen period. Derived, never stored. */
export function TrendCard({ workouts }: { workouts: WorkoutSession[] }) {
  const [range, setRange] = useState<ProgressRange>("month");
  const [metric, setMetric] = useState<TrendMetric>("workouts");
  const trend = progressTrend(workouts, range);
  const { previous, firstDate } = trend;
  const comparable = previous !== null && previous.workouts > 0;
  // Saving started during the previous period: a change against it would mislead.
  const partial = previous !== null && firstDate !== null && firstDate > previous.start;

  const describe = (bucket: TrendBucket) => ({
    value: metricText(metric, bucket[metric]),
    when: `${span(bucket)}${bucket.open ? " · עד היום" : ""}`,
  });

  const comparison = !previous
    ? `מאז האימון השמור הראשון, ${dayMonth(trend.start)}`
    : !comparable
      ? `אין אימונים שמורים להשוואה ב־${span(previous)}`
      : `לעומת ${metricText(metric, previous[metric])} ב־${span(previous)}${
          partial
            ? ` (התיעוד התחיל ב־${dayMonth(firstDate!)})`
            : ""
        }`;

  const empty =
    trend.workouts === 0
      ? "לא נשמרו אימונים בתקופה הזו"
      : metric === "sets" && trend.sets === 0
        ? "אין סטים שסומנו כבוצעו בתקופה הזו"
        : metric === "volumeKg" && trend.volumeKg === 0
          ? "אין סטים שבוצעו עם משקל בתקופה הזו"
          : null;

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label="טווח זמן"
        className="grid grid-cols-4 gap-1 rounded-2xl border border-border bg-surface-2 p-1"
      >
        {RANGES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={range === value}
            onClick={() => setRange(value)}
            className={cn(
              "tap h-11 rounded-xl text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
              range === value
                ? "bg-surface font-bold text-foreground shadow-soft dark:bg-[color:var(--border-strong)]"
                : "font-semibold text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <Card data-testid="progress-trend" className="space-y-3 p-3">
        <div role="group" aria-label="מדד" className="grid grid-cols-3 gap-1">
          {METRICS.map(({ value, label }) => {
            const delta =
              comparable && !partial ? deltaText(value, trend[value], previous[value]) : null;
            const active = metric === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                data-metric={value}
                onClick={() => setMetric(value)}
                className={cn(
                  "tap min-w-0 rounded-xl px-2 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
                  active && "bg-[color:var(--accent-strength-soft)]",
                )}
              >
                <span
                  className={cn(
                    "block text-[11px] font-semibold",
                    active ? "text-foreground" : "text-muted",
                  )}
                >
                  {label}
                </span>
                <span className="block text-[18px] font-extrabold leading-tight tabular-nums text-foreground">
                  {num(trend[value])}
                </span>
                {comparable && !partial && (
                  <span
                    dir="ltr"
                    className="block text-end text-[11.5px] font-semibold tabular-nums text-muted"
                  >
                    {delta ?? "\u00a0"}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {empty ? (
          <p className="rounded-xl bg-surface-2 px-4 py-8 text-center text-[13px] text-muted">
            {empty}
          </p>
        ) : (
          <TrendChart
            key={range}
            buckets={trend.buckets}
            metric={metric}
            step={trend.step}
            color="var(--accent-strength)"
            name={`${METRICS.find((m) => m.value === metric)!.label}, לפי תאריך`}
            describe={describe}
          />
        )}
        {firstDate !== null && (
          <p data-testid="trend-comparison" className="text-[11.5px] tabular-nums text-muted">
            {comparison}
          </p>
        )}
      </Card>
    </div>
  );
}
