// Weekly activity and personal records for the Progress screen. Pure, SSR-safe, no
// storage access: callers pass the store data in. See docs/PROGRESS.md.

import type {
  FoodLog,
  WaterLog,
  WorkoutSession,
} from "./fitness-types";
import { startOfWeekISO, toISODate, todayISO } from "./utils";
import { setMetrics } from "./workout-metrics";

/* ------------------------------- Shared ------------------------------- */

/** Add `days` to a local ISO date without timezone drift. */
function addDaysISO(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Short Hebrew weekday letters, Sunday-first (matches `startOfWeekISO`). */
const WEEKDAY_LETTERS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"] as const;

/* ----------------------------- Weekly trends --------------------------- */
// A compact 7-day (Sun→Sat) activity grid per pillar. Visual motivation, not a
// chart — each day is simply "logged something" / "nothing" / "still ahead".

export type DayState = "done" | "empty" | "future";

export interface ActivityDay {
  iso: string;
  /** Short Hebrew weekday letter (א…ש). */
  label: string;
  state: DayState;
  isToday: boolean;
}

export interface ActivityRow {
  key: "workouts" | "water" | "nutrition";
  days: ActivityDay[];
  /** How many days this week were active. */
  count: number;
}

function buildRow(
  key: ActivityRow["key"],
  activeDates: Set<string>,
): ActivityRow {
  const weekStart = startOfWeekISO();
  const today = todayISO();
  let count = 0;
  const days: ActivityDay[] = WEEKDAY_LETTERS.map((letter, i) => {
    const iso = addDaysISO(weekStart, i);
    const done = activeDates.has(iso);
    if (done) count++;
    const state: DayState = done ? "done" : iso > today ? "future" : "empty";
    return { iso, label: letter, state, isToday: iso === today };
  });
  return { key, days, count };
}

/**
 * Build the three weekly trend rows (workouts / water / nutrition) for the
 * current Sunday-first week. A day is "done" when the user logged any activity
 * for that pillar on that date; days after today read as "future" (neutral),
 * never as missed.
 */
export function weeklyActivity(
  workouts: WorkoutSession[],
  foodLogs: FoodLog[],
  waterLogs: WaterLog[],
): ActivityRow[] {
  const workoutDates = new Set(workouts.map((w) => w.date));
  const waterDates = new Set(
    waterLogs.filter((l) => l.totalMl > 0).map((l) => l.date),
  );
  const nutritionDates = new Set(foodLogs.map((l) => l.date));

  return [
    buildRow("workouts", workoutDates),
    buildRow("water", waterDates),
    buildRow("nutrition", nutritionDates),
  ];
}

/* --------------------------- Personal records -------------------------- */

export interface PersonalRecord {
  exerciseId: string;
  /** Heaviest completed set for this exercise. */
  topWeightKg: number;
  /** Reps performed on that heaviest set. */
  reps: number;
  /** Date the record was set (ISO). */
  date: string;
}

/**
 * Heaviest completed set per exercise, with the reps + date of that
 * set for context. Derived purely from saved workout history (no schema change).
 * Returned sorted by weight (heaviest first) and capped to `limit`.
 */
export function personalRecords(
  workouts: WorkoutSession[],
  limit = 6,
): PersonalRecord[] {
  const best = new Map<string, PersonalRecord>();
  for (const session of workouts) {
    for (const entry of session.exercises) {
      const { top } = setMetrics(entry.sets);
      if (!top || top.weightKg <= 0) continue;
      const current = best.get(entry.exerciseId);
      if (!current || top.weightKg > current.topWeightKg) {
        best.set(entry.exerciseId, {
          exerciseId: entry.exerciseId,
          topWeightKg: top.weightKg,
          reps: top.reps,
          date: session.date,
        });
      }
    }
  }
  return [...best.values()]
    .sort((a, b) => b.topWeightKg - a.topWeightKg)
    .slice(0, limit);
}
