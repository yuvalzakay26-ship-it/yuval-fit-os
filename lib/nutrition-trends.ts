// Nutrition over time for the Progress screen: what the diary holds per day, and averages
// across logged days. Pure functions; nothing here is stored. See docs/PROGRESS.md.

import type { FoodLog } from "./fitness-types";
import { nextStart, rangeStart, stepStart, type ProgressRange, type TrendStep } from "./progress-trends";
import { addDaysISO, toISODate } from "./utils";

export type NutritionMetric = "calories" | "protein" | "carbs" | "fat";
export const NUTRITION_METRICS: NutritionMetric[] = ["calories", "protein", "carbs", "fat"];

/**
 * What an entry says about a metric, or null when it was never entered. Calories are left
 * out of an entry then, but macros are stored as 0, so all-zero macros count as a value
 * only when they come from a reference record or go with zero calories.
 */
export function entryValue(log: FoodLog, metric: NutritionMetric): number | null {
  if (metric === "calories") return log.calories ?? null;
  const entered =
    log.protein + log.carbs + log.fat > 0 || log.referenceId !== undefined || log.calories === 0;
  return entered ? log[metric] : null;
}

export interface NutritionPoint {
  /** First and last day, inclusive. The same day when the step is a day. */
  start: string;
  end: string;
  /** The day's sum, or the average of the logged days. Null is unknown, which isn't 0. */
  value: number | null;
  /** Days the value is based on. */
  days: number;
  /** Contains today, which isn't over. */
  open: boolean;
  /** Some entries have no value for the metric, so the sum is known to be too low. */
  incomplete: boolean;
}

export interface NutritionTrend {
  start: string;
  step: TrendStep;
  /** Days in the period up to today, and those with at least one entry. */
  totalDays: number;
  loggedDays: number;
  todayLogged: boolean;
  /** Across logged days before today that have a value; null without any. */
  averages: Record<NutritionMetric, number | null>;
  /** Days with entries that lack a value, per metric. */
  incompleteDays: Record<NutritionMetric, number>;
  points: Record<NutritionMetric, NutritionPoint[]>;
}

interface Day {
  sum: number | null;
  incomplete: boolean;
}

function dayOf(logs: FoodLog[], metric: NutritionMetric): Day {
  const values = logs.map((log) => entryValue(log, metric));
  const known = values.filter((v) => v !== null);
  return {
    sum: known.length > 0 ? known.reduce((a, b) => a + b, 0) : null,
    incomplete: known.length < values.length,
  };
}

const average = (values: number[]) =>
  values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;

const byMetric = <T>(get: (metric: NutritionMetric) => T) =>
  Object.fromEntries(NUTRITION_METRICS.map((m) => [m, get(m)])) as Record<NutritionMetric, T>;

export function nutritionTrend(
  logs: FoodLog[],
  range: ProgressRange,
  now: Date = new Date(),
): NutritionTrend {
  const today = toISODate(now);
  const byDate = new Map<string, FoodLog[]>();
  for (const log of logs) {
    if (log.date > today) continue;
    const day = byDate.get(log.date);
    if (day) day.push(log);
    else byDate.set(log.date, [log]);
  }

  const first = [...byDate.keys()].sort()[0] ?? today;
  const start = range === "all" ? first : rangeStart(range, now);
  const dates: string[] = [];
  for (let date = start; date <= today; date = addDaysISO(date, 1)) dates.push(date);
  const logged = dates.filter((date) => byDate.has(date));

  // Daily, until a phone can't show that many points.
  const step: TrendStep =
    dates.length <= 26 * 7 ? "day" : dates.length <= 3 * 366 ? "week" : "month";
  // A week always shows its seven days.
  const until = range === "week" ? addDaysISO(start, 6) : today;
  const spans: Array<{ start: string; end: string; dates: string[] }> = [];
  for (let from = stepStart(start, step); from <= until; from = nextStart(from, step)) {
    spans.push({ start: from, end: addDaysISO(nextStart(from, step), -1), dates: [] });
  }
  let at = 0;
  for (const date of logged) {
    while (spans[at].end < date) at++;
    spans[at].dates.push(date);
  }

  const days = byMetric(
    (metric) => new Map(logged.map((date) => [date, dayOf(byDate.get(date)!, metric)])),
  );
  /** Today counts only as its own point: an average would treat it as a finished day. */
  const finished = (metric: NutritionMetric, from: string[]) =>
    from.flatMap((date) => {
      const sum = days[metric].get(date)!.sum;
      return date === today || sum === null ? [] : [sum];
    });

  return {
    start,
    step,
    totalDays: dates.length,
    loggedDays: logged.length,
    todayLogged: byDate.has(today),
    averages: byMetric((metric) => average(finished(metric, logged))),
    incompleteDays: byMetric(
      (metric) => logged.filter((date) => days[metric].get(date)!.incomplete).length,
    ),
    points: byMetric((metric) =>
      spans.map((span) => {
        const day = step === "day" && span.dates.length > 0 ? days[metric].get(span.start)! : null;
        const values = finished(metric, span.dates);
        return {
          start: span.start,
          end: span.end < today ? span.end : span.start > today ? span.end : today,
          value: step === "day" ? (day?.sum ?? null) : average(values),
          days: step === "day" ? span.dates.length : values.length,
          open: span.start <= today && span.end >= today,
          incomplete: span.dates.some((date) => days[metric].get(date)!.incomplete),
        };
      }),
    ),
  };
}
