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

export interface SetMetrics {
  /** Completed sets, including ones without numbers such as a plank. */
  sets: number;
  reps: number;
  /** Weight × reps in kg, unrounded. Bodyweight sets add 0. */
  volumeKg: number;
  /** The heaviest completed set; the first one when several tie. */
  top: SetEntry | null;
}

export function setMetrics(sets: SetEntry[]): SetMetrics {
  const metrics: SetMetrics = { sets: 0, reps: 0, volumeKg: 0, top: null };
  for (const set of completedSets(sets)) {
    metrics.sets += 1;
    metrics.reps += set.reps;
    metrics.volumeKg += set.weightKg * set.reps;
    if (!metrics.top || set.weightKg > metrics.top.weightKg) metrics.top = set;
  }
  return metrics;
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
