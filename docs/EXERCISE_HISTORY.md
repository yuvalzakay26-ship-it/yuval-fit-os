# Exercise performance history V1

`/exercises/[id]` (`ExerciseHistoryView`), opened from an exercise in the library and from
the personal records on `/progress`. Derived on every render by `lib/exercise-history.ts`
from saved workouts; nothing is stored or backed up.

- Only sets marked as done count (`lib/workout-metrics.ts`). A workout without any is not
  a session here.
- Last performance, personal best and session count are always all-time. The time filter
  applies to the chart, the totals and the set list.
- Last month / three months start on the same day of the month, inclusive, or on the
  month's last day when it is shorter.
- The personal best is the Progress screen's record (`personalRecords`): most weight, then
  most reps, on the day it was first reached. An exercise done
  only without weight uses the most reps in one set.
- Training days more than 4 weeks apart are not connected in the chart.
- The chart shows the best completed set per day, past on the right. Sets without
  weight are left out. The set list is newest first.
- Exercises that left the library still open, under their stored id.

Checks: `e2e/exercise-history.spec.ts`.
