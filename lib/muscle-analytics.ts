// Completed sets per muscle group for one Sunday–Saturday week. Pure functions over
// saved workouts; nothing here is stored. See docs/MUSCLE_ANALYTICS.md.

import type { MuscleGroup, WorkoutSession } from "./fitness-types";
import { getExerciseById, MUSCLE_GROUP_LABELS } from "./seed-exercises";
import { startOfWeekISO, toISODate } from "./utils";
import { setMetrics } from "./workout-metrics";

export interface MuscleSets {
  group: MuscleGroup;
  /** Sets of exercises that mainly train this group. */
  primary: number;
  /** Sets of other exercises that also involve it. Never part of a total. */
  secondary: number;
}

export interface MuscleWeek {
  /** Sunday and the last day counted, normally Saturday (YYYY-MM-DD). */
  start: string;
  end: string;
  /** Workouts saved in the week, including ones without completed sets. */
  workouts: number;
  /** Every completed set once: all `primary` counts plus `unassigned`. */
  totalSets: number;
  /** Sets of exercises that are no longer in the library, so have no group. */
  unassigned: number;
  groups: Record<MuscleGroup, MuscleSets>;
}

const GROUPS = Object.keys(MUSCLE_GROUP_LABELS) as MuscleGroup[];

/**
 * The week `offset` weeks from the current one (0 = this week, -1 = last week), or
 * only its first `days` days.
 */
export function muscleWeek(
  workouts: WorkoutSession[],
  offset = 0,
  now: Date = new Date(),
  days = 7,
): MuscleWeek {
  // Calendar days, not multiples of 24 hours, so clock changes don't matter.
  const [year, month, date] = startOfWeekISO(now).split("-").map(Number);
  const sunday = date + offset * 7;
  const week: MuscleWeek = {
    start: toISODate(new Date(year, month - 1, sunday)),
    end: toISODate(new Date(year, month - 1, sunday + days - 1)),
    workouts: 0,
    totalSets: 0,
    unassigned: 0,
    groups: Object.fromEntries(
      GROUPS.map((group) => [group, { group, primary: 0, secondary: 0 }]),
    ) as Record<MuscleGroup, MuscleSets>,
  };

  for (const workout of workouts) {
    if (workout.date < week.start || workout.date > week.end) continue;
    week.workouts += 1;
    for (const entry of workout.exercises) {
      const { sets } = setMetrics(entry.sets);
      week.totalSets += sets;
      const exercise = getExerciseById(entry.exerciseId);
      if (!exercise) {
        week.unassigned += sets;
        continue;
      }
      week.groups[exercise.muscleGroup].primary += sets;
      for (const group of new Set(exercise.secondaryMuscles)) {
        if (group !== exercise.muscleGroup) week.groups[group].secondary += sets;
      }
    }
  }
  return week;
}

/**
 * What the week at `offset` is compared with. The current week isn't over, so it gets
 * the same days of last week (Sunday through today's weekday); past weeks get the
 * whole week before them.
 */
export function comparisonWeek(
  workouts: WorkoutSession[],
  offset = 0,
  now: Date = new Date(),
): MuscleWeek {
  return muscleWeek(workouts, offset - 1, now, offset === 0 ? now.getDay() + 1 : 7);
}

export interface MuscleRow extends MuscleSets {
  previousPrimary: number;
}

/** Groups trained in either week, most primary sets first. */
export function muscleRows(week: MuscleWeek, previous: MuscleWeek): MuscleRow[] {
  return GROUPS.map((group) => ({
    ...week.groups[group],
    previousPrimary: previous.groups[group].primary,
  }))
    .filter((row) => row.primary + row.secondary + row.previousPrimary > 0)
    .sort((a, b) => b.primary - a.primary || b.secondary - a.secondary);
}
