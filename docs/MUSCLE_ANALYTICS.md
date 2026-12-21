# Muscle group analytics V1

`/progress` → "סטים לפי קבוצת שריר" (`MuscleGroupCard`): completed sets per muscle group
for one Sunday–Saturday week, compared with the week before. Calculated on every render
by `lib/muscle-analytics.ts` from saved workouts; nothing is stored or backed up.

- Only sets marked as done count (`setMetrics` in `lib/workout-metrics.ts`).
- Groups come from the exercise library's `muscleGroup` and `secondaryMuscles`, not from
  the groups saved on the workout.
- The total counts each set once, under its primary group. Secondary sets have their own
  thin bar and number, and are never added to a total or a comparison.
- Exercises that left the library count in the total and are reported as unassigned.
- For the current week, the comparison is with the whole previous week.

Out of scope: volume targets and recommendations.

Checks: `e2e/muscle-analytics.spec.ts`.
