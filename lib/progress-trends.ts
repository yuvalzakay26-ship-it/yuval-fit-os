// The Progress charts: completed workouts grouped by day, week, month or year, and the
// period they are compared with. Pure functions; nothing here is stored.
// See docs/PROGRESS.md.

import { workoutTotals } from "./analytics";
import type { WorkoutSession } from "./fitness-types";
import { startOfWeekISO, toISODate } from "./utils";
import { isCompletedWorkout } from "./workout-metrics";

export type ProgressRange = "week" | "month" | "3m" | "all";
export type TrendMetric = "workouts" | "sets" | "volumeKg";
export type TrendStep = "day" | "week" | "month" | "year";

export interface TrendTotals {
  /** Workouts with at least one completed set. */
  workouts: number;
  /** Completed sets only. */
  sets: number;
  volumeKg: number;
}

export interface TrendPeriod extends TrendTotals {
  /** First and last day, inclusive (YYYY-MM-DD). */
  start: string;
  end: string;
}

export interface TrendBucket extends TrendPeriod {
  /** Days before the first completed workout or after today have no data, which isn't 0. */
  state: "tracked" | "before" | "future";
  /** Contains today and isn't over, so its numbers can still grow. */
  open: boolean;
}

export interface ProgressTrend extends TrendPeriod {
  step: TrendStep;
  buckets: TrendBucket[];
  /** The same days one period earlier. Null for all time. */
  previous: TrendPeriod | null;
  /** The first completed workout, or null without one. */
  firstDate: string | null;
}

// Whole weeks including the current one, so every point covers seven days and both
// periods have the same weekdays. 5 and 14 weeks always include a full month / 3 months.
const WEEKS = { week: 1, month: 5, "3m": 14 } as const;

function parse(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Calendar days, so clock changes don't matter. */
function addDays(iso: string, days: number): string {
  const date = parse(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** The first day of a range that ends today. */
export function rangeStart(range: Exclude<ProgressRange, "all">, now: Date): string {
  return addDays(startOfWeekISO(now), 7 - WEEKS[range] * 7);
}

function period(workouts: WorkoutSession[], start: string, end: string): TrendPeriod {
  const totals = workoutTotals(workouts.filter((w) => w.date >= start && w.date <= end));
  return {
    start,
    end,
    workouts: totals.totalWorkouts,
    sets: totals.totalSets,
    volumeKg: totals.totalVolumeKg,
  };
}

export function stepStart(iso: string, step: TrendStep): string {
  if (step === "week") return startOfWeekISO(parse(iso));
  if (step === "month") return `${iso.slice(0, 7)}-01`;
  if (step === "year") return `${iso.slice(0, 4)}-01-01`;
  return iso;
}

export function nextStart(iso: string, step: TrendStep): string {
  if (step === "day") return addDays(iso, 1);
  if (step === "week") return addDays(iso, 7);
  const [year, month] = iso.split("-").map(Number);
  return toISODate(step === "month" ? new Date(year, month, 1) : new Date(year + 1, 0, 1));
}

/** The finest step that keeps an all-time chart readable on a phone. */
function allTimeStep(first: string, last: string): TrendStep {
  const days = (parse(last).getTime() - parse(first).getTime()) / 86_400_000;
  return days <= 26 * 7 ? "week" : days <= 3 * 365 ? "month" : "year";
}

export function progressTrend(
  workouts: WorkoutSession[],
  range: ProgressRange,
  now: Date = new Date(),
): ProgressTrend {
  const today = toISODate(now);
  const dates = workouts.filter(isCompletedWorkout).map((w) => w.date).sort();
  const firstDate = dates[0] ?? null;

  let start: string;
  const end = today;
  let step: TrendStep;
  let previous: TrendPeriod | null = null;
  if (range === "all") {
    start = firstDate !== null && firstDate < today ? firstDate : today;
    step = allTimeStep(start, today);
  } else {
    const days = WEEKS[range] * 7;
    start = rangeStart(range, now);
    step = range === "week" ? "day" : "week";
    previous = period(workouts, addDays(start, -days), addDays(end, -days));
  }

  const buckets: TrendBucket[] = [];
  // A week chart always shows all seven days; other charts end with today's bucket.
  const until = range === "week" ? addDays(start, 6) : end;
  for (let from = stepStart(start, step); from <= until; from = nextStart(from, step)) {
    const to = addDays(nextStart(from, step), -1);
    buckets.push({
      ...period(workouts, from, to < today || from > today ? to : today),
      state:
        from > today ? "future" : firstDate === null || to < firstDate ? "before" : "tracked",
      open: from <= today && to >= today,
    });
  }
  return { ...period(workouts, start, end), step, buckets, previous, firstDate };
}
