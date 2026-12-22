# Progress

`/progress` (`components/progress/`). Read-only: everything is calculated on render from
saved data, and nothing is stored or backed up.

1. **Trend** (`TrendCard`, `TrendChart`, `lib/progress-trends.ts`): workouts, completed
   sets and volume. The three totals are the metric switch. All are area charts
   (`components/ui/AreaChart.tsx`, shared with the exercise history); drag, tap or use the
   arrow keys to read a value.
2. **Muscle groups** by week: [`MUSCLE_ANALYTICS.md`](MUSCLE_ANALYTICS.md).
3. **Personal records**, each linking to [`EXERCISE_HISTORY.md`](EXERCISE_HISTORY.md).
4. **Last workout**.
5. **Habits and measurements** (`HabitsCard`): water, protein, supplements, gym visits,
   and the weight and height from the profile (weight falls back to the protein
   calculator). Only current values exist for these two, so there is no chart.

## Ranges

| Range | Days | Points | Compared with |
| --- | --- | --- | --- |
| שבוע | Sunday to today | day | same days last week |
| חודש | this week and the 4 before it | week | same days 5 weeks earlier |
| 3 חודשים | this week and the 13 before it | week | same days 14 weeks earlier |
| הכל | since the first saved workout | week, month or year, by length | nothing |

Whole weeks, so weekly points cover seven days and both periods have the same weekdays.

## Honest numbers

- Sets and volume count completed sets only (`lib/workout-metrics.ts`). Workouts count
  every saved workout, as in the rest of the app.
- Periods before the first saved workout, or still ahead, have no point and can't be
  selected; they are not zero, and nothing is drawn through them. A week without workouts in
  between is a real zero. A single period is a dot. The current one is labelled "עד היום" and dashed on the line.
- Without workouts in the previous period there is no comparison. If saving started during
  it, the comparison says so and shows no change.

Checks: `e2e/progress.spec.ts`, `e2e/workout-history-progress.spec.ts`.
