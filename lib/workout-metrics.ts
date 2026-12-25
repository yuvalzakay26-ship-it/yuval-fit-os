// The one place that turns saved sets into performance numbers. Pure functions.
//
// Finishing a workout also saves the sets that were not marked, with their planned
// values, and old records may have no mark at all. Neither is evidence that the set
// was done, so only `completed: true` counts. Stored records are never changed.

import type { SetEntry, WorkoutSession } from "./fitness-types";

/** The sets explicitly marked as done, with their original set numbers. */
export function completedSets(sets: SetEntry[]): SetEntry[] {
  return sets.filter((set) => set.completed === true);
}

/** Whether a set beats another: more weight, or more reps with the same weight. */
export function beatsSet(
  a: Pick<SetEntry, "weightKg" | "reps">,
  b: Pick<SetEntry, "weightKg" | "reps">,
): boolean {
  return a.weightKg > b.weightKg || (a.weightKg === b.weightKg && a.reps > b.reps);
}

export interface SetMetrics {
  /** Completed sets, including ones without numbers such as a plank. */
  sets: number;
  reps: number;
  /** Weight × reps in kg, unrounded. Bodyweight sets add 0. */
  volumeKg: number;
  /** The best completed set (see `beatsSet`); the first one when several are equal. */
  top: SetEntry | null;
}

export function setMetrics(sets: SetEntry[]): SetMetrics {
  const metrics: SetMetrics = { sets: 0, reps: 0, volumeKg: 0, top: null };
  for (const set of completedSets(sets)) {
    metrics.sets += 1;
    metrics.reps += set.reps;
    metrics.volumeKg += set.weightKg * set.reps;
    if (!metrics.top || beatsSet(set, metrics.top)) metrics.top = set;
  }
  return metrics;
}

/**
 * Whether a saved workout counts as done: at least one set was. Used wherever workouts
 * are counted or shown as completed; the others stay in the history as they were saved.
 */
export function isCompletedWorkout(session: WorkoutSession): boolean {
  return session.exercises.some((entry) => completedSets(entry.sets).length > 0);
}

/** How long the workout took, or null when that was never recorded. */
export function sessionDurationMs(session: WorkoutSession): number | null {
  const ms = session.durationMs;
  return typeof ms === "number" && Number.isFinite(ms) && ms >= 0 ? ms : null;
}

export interface SessionMetrics extends SetMetrics {
  /** Exercises with at least one completed set. */
  exercises: number;
}

export function sessionMetrics(session: WorkoutSession): SessionMetrics {
  return {
    ...setMetrics(session.exercises.flatMap((entry) => entry.sets)),
    exercises: session.exercises.filter((e) => completedSets(e.sets).length > 0).length,
  };
}
