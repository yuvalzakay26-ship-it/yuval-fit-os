// Everything the exercise history screen shows, derived from saved workouts. Pure
// functions; nothing here is stored. See docs/EXERCISE_HISTORY.md.

import type { SetEntry, WorkoutSession } from "./fitness-types";
import { personalRecords } from "./progress-insights";
import { toISODate } from "./utils";
import { beatsSet, completedSets, setMetrics, type SetMetrics } from "./workout-metrics";

/** One workout in which at least one set of the exercise was done. */
export interface ExerciseSession {
  workoutId: string;
  date: string;
  title: string;
  /** The completed sets, with their original set numbers. */
  sets: SetEntry[];
  metrics: SetMetrics;
}

/** Workouts with completed sets of this exercise, in the order given (newest first). */
export function exerciseSessions(
  workouts: WorkoutSession[],
  exerciseId: string,
): ExerciseSession[] {
  return workouts.flatMap((workout) => {
    const sets = completedSets(
      workout.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets),
    );
    if (sets.length === 0) return [];
    const { id: workoutId, date, title } = workout;
    return [{ workoutId, date, title, sets, metrics: setMetrics(sets) }];
  });
}

export interface ExerciseBest {
  /** 0 when the exercise was only done without weight; then `reps` is the record. */
  weightKg: number;
  reps: number;
  date: string;
}

/**
 * The best completed set, the same record the Progress screen lists. Without any
 * weight, the completed set with the most reps, on the day it was first done. Null when no set has numbers.
 */
export function exerciseBest(
  workouts: WorkoutSession[],
  exerciseId: string,
): ExerciseBest | null {
  const record = personalRecords(workouts, Infinity).find((r) => r.exerciseId === exerciseId);
  if (record) return { weightKg: record.topWeightKg, reps: record.reps, date: record.date };
  let best: ExerciseBest | null = null;
  for (const { date, sets } of exerciseSessions(workouts, exerciseId)) {
    for (const { reps } of sets) {
      const most: number = best?.reps ?? 0;
      if (reps > most || (best && reps === most && date < best.date)) best = { weightKg: 0, reps, date };
    }
  }
  return best;
}

export type HistoryRange = "1m" | "3m" | "all";

/** First day of the range (YYYY-MM-DD, inclusive), or null for all time. */
export function rangeStart(range: HistoryRange, now: Date = new Date()): string | null {
  if (range === "all") return null;
  const month = now.getMonth() - (range === "1m" ? 1 : 3);
  // 31 March minus a month is the last day of February, not 3 March.
  const lastDay = new Date(now.getFullYear(), month + 1, 0).getDate();
  return toISODate(new Date(now.getFullYear(), month, Math.min(now.getDate(), lastDay)));
}

export function sessionsInRange(
  sessions: ExerciseSession[],
  range: HistoryRange,
  now: Date = new Date(),
): ExerciseSession[] {
  const start = rangeStart(range, now);
  return start === null ? sessions : sessions.filter((s) => s.date >= start);
}

export interface WeightPoint {
  date: string;
  weightKg: number;
  reps: number;
}

/** The best completed set of each day, oldest first. Days without weight are left out. */
export function weightPoints(sessions: ExerciseSession[]): WeightPoint[] {
  const byDay = new Map<string, WeightPoint>();
  for (const { date, metrics } of sessions) {
    const { top } = metrics;
    if (!top || top.weightKg <= 0) continue;
    const best = byDay.get(date);
    if (!best || beatsSet(top, best)) {
      byDay.set(date, { date, weightKg: top.weightKg, reps: top.reps });
    }
  }
  return [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
