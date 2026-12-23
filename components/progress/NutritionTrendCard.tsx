"use client";

import { useState } from "react";
import type { FoodLog } from "@/lib/fitness-types";
import {
  NUTRITION_METRICS,
  nutritionTrend,
  type NutritionMetric,
  type NutritionPoint,
} from "@/lib/nutrition-trends";
import type { ProgressRange } from "@/lib/progress-trends";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { dayMonth, span } from "./period";
import { TrendChart } from "./TrendChart";

const LABELS: Record<NutritionMetric, string> = {
  calories: "קלוריות",
  protein: "חלבון",
  carbs: "פחמימות",
  fat: "שומן",
};

const num = (n: number) => Math.round(n).toLocaleString("en-US");
const dayCount = (n: number) => (n === 1 ? "יום אחד" : `${n} ימים`);

/** What the diary holds over a period. Unlogged days are gaps, never zeros. */
export function NutritionTrendCard({ logs, range }: { logs: FoodLog[]; range: ProgressRange }) {
  const [metric, setMetric] = useState<NutritionMetric>("calories");
  const trend = nutritionTrend(logs, range);
  const points = trend.points[metric];
  const incomplete = trend.incompleteDays[metric];

  const describe = (point: NutritionPoint) => ({
    value: `${num(point.value ?? 0)} ${metric === "calories" ? "קל׳" : "ג׳"}`,
    when: [
      trend.step === "day" ? dayMonth(point.start) : span(point),
      trend.step !== "day" && `ממוצע של ${dayCount(point.days)}`,
      trend.step === "day" && point.open && "עד עכשיו",
      point.incomplete && "חסרים ערכים",
    ]
      .filter(Boolean)
      .join(" · "),
  });

  const notes = [
    "הממוצע הוא של מה שנרשם בימים המתועדים, גם אם התיעוד בהם חלקי.",
    trend.todayLogged && "היום עוד לא הסתיים ולכן אינו בממוצע.",
    incomplete > 0 &&
      `${incomplete === 1 ? "ביום אחד" : `ב־${incomplete} ימים`} יש מאכלים בלי ערך של ${LABELS[metric]}.`,
  ].filter(Boolean);

  return (
    <Card data-testid="nutrition-trend" className="space-y-3 p-3">
      <div className="flex items-baseline justify-between gap-2 px-1 text-[12px] text-muted">
        <span>ממוצע ליום מתועד</span>
        <span data-testid="logged-days" className="font-semibold tabular-nums text-foreground">
          {trend.loggedDays} מתוך {dayCount(trend.totalDays)} מתועדים
        </span>
      </div>
      <div role="group" aria-label="ערך תזונתי" className="grid grid-cols-4 gap-1">
        {NUTRITION_METRICS.map((value) => {
          const active = metric === value;
          const average = trend.averages[value];
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              data-metric={value}
              onClick={() => setMetric(value)}
              className={cn(
                "tap min-h-11 min-w-0 rounded-xl px-2 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
                active && "bg-[color:var(--accent-nutrition-soft)]",
              )}
            >
              <span
                className={cn(
                  "block text-[11px] font-semibold",
                  active ? "text-foreground" : "text-muted",
                )}
              >
                {LABELS[value]}
              </span>
              <span className="block whitespace-nowrap text-[17px] font-extrabold leading-tight tabular-nums text-foreground">
                {average === null ? "—" : num(average)}
                {average !== null && value !== "calories" && (
                  <span className="ms-0.5 text-[11px] font-medium text-muted">ג׳</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {points.some((point) => point.value !== null) ? (
        <TrendChart
          key={range}
          testId="nutrition-chart"
          buckets={points}
          value={(point) => point.value}
          step={trend.step}
          integer
          color="var(--accent-nutrition)"
          name={`${LABELS[metric]}, לפי תאריך`}
          describe={describe}
        />
      ) : (
        <p className="rounded-xl bg-surface-2 px-4 py-8 text-center text-[13px] text-muted">
          {trend.loggedDays === 0
            ? "לא נרשם אוכל בתקופה הזו"
            : trend.averages[metric] === null && incomplete < trend.loggedDays
              ? "אין עדיין יום שהסתיים בתקופה הזו"
              : `לא הוזנו ערכים של ${LABELS[metric]} בתקופה הזו`}
        </p>
      )}
      {trend.loggedDays > 0 && (
        <p data-testid="nutrition-notes" className="px-1 text-[11.5px] leading-relaxed text-muted">
          {notes.join(" ")}
        </p>
      )}
    </Card>
  );
}
