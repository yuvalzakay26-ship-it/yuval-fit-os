# Progress

`/progress` (`components/progress/`). Read-only: everything is calculated on render from
saved data, and nothing is stored or backed up.

1. **Trend** (`TrendCard`, `TrendChart`, `lib/progress-trends.ts`): workouts, completed
   sets and volume. The three totals are the metric switch. All are area charts
   (`components/ui/AreaChart.tsx`, shared with the exercise history); drag, tap or use the
   arrow keys to read a value.
2. **Nutrition** (`NutritionTrendCard`, `lib/nutrition-trends.ts`): calories, protein, carbs and
   fat per day, with averages. Same period filter. Shown once any food was logged.
3. **Muscle groups** by week: [`MUSCLE_ANALYTICS.md`](MUSCLE_ANALYTICS.md).
4. **Personal records**, each linking to [`EXERCISE_HISTORY.md`](EXERCISE_HISTORY.md).
5. **Last workout**.
6. **Habits and measurements** (`HabitsCard`): water, protein, supplements, gym visits,
   and the weight and height from the profile (weight falls back to the protein
   calculator). Only current values exist for these two, so there is no chart.

## Ranges

| Range | Days | Points | Compared with |
| --- | --- | --- | --- |
| שבוע | Sunday to today | day | same days last week |
| חודש | this week and the 4 before it | week | same days 5 weeks earlier |
| 3 חודשים | this week and the 13 before it | week | same days 14 weeks earlier |
| הכל | since the first completed workout | week, month or year, by length | nothing |

Whole weeks, so weekly points cover seven days and both periods have the same weekdays.

## Honest numbers

- Sets and volume count completed sets only (`lib/workout-metrics.ts`). A workout counts
  when it has at least one (`isCompletedWorkout`), here and on Today, in the weekly plan and as
  the last workout. The others stay in the history, labelled.
- A record is the heaviest set, then the one with more reps (`beatsSet`), on the day it was
  first reached.
- Periods before the first completed workout, or still ahead, have no point and can't be
  selected; they are not zero, and nothing is drawn through them. A week without workouts in
  between is a real zero. A single period is a dot. The current one is labelled "עד היום" and dashed on the line.
- Without workouts in the previous period there is no comparison. If saving started during
  it, the comparison says so and shows no change.

## Nutrition numbers

- A day is logged when it has an entry. Days without one are gaps in the line, not zeros.
- Averages are per logged day and describe what was logged. The app can't know whether a day
  is complete, and says so. Today isn't over, so it is a point but isn't averaged.
- The protein average under habits is the same number, for the same period.
- Values that were never entered are unknown, not zero (`entryValue` in `lib/food-values.ts`,
  also used by the diary). An entered 0 is shown as 0. A day with only such entries has no
  point and isn't averaged; a day with some of them is marked "חסרים ערכים".
- Points are days. Beyond 26 weeks of "הכל" they are weekly, then monthly, averages.

Checks: `e2e/progress.spec.ts`, `e2e/workout-history-progress.spec.ts`.
