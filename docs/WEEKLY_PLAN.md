# Weekly training plan V1

One recurring Sunday–Saturday plan. Each weekday holds a workout template, a rest
day, or nothing (unplanned). Edited on `/workouts` (`WeeklyPlanCard`, tap a day →
`PlanDaySheet`). Out of scope: multi-week programs, AI, volume targets.

## Data

- `yfos:weekly-plan:v1` → `{ version: 1, days: { "0".."6": { type: "workout",
  templateId, title } | { type: "rest" } } }`. 0 = Sunday; a missing day is
  unplanned. Reads go through `sanitizeWeeklyPlan`.
- `WorkoutSession.templateId?` and the active draft's `templateId?` record which
  template a session was started from. Additive; older sessions lack it and
  therefore never complete a planned day.

## Completion

Derived on every read by `buildPlanWeek` (`lib/weekly-plan.ts`), never stored. A
workout completes a day that has its template: the exact date first, then as a
make-up for the earliest missed day before it. It never completes a future day.
One workout completes at most one day, and repeats of a template on one date count
once. A workout with no set marked as done completes nothing and isn't counted as
outside the plan either. Changing the plan never touches saved workouts, but it does re-evaluate the
current week.

## Templates

Renames show immediately (the plan stores the id). A deleted template leaves its
day in place with the last known name and a prompt to choose another; it can't be
started, and isn't counted as planned unless it was already completed.

## Today

Card priority: unsaved draft → today's planned workout → completed today → rest day
→ start. The planned start links to `/workouts?start=<templateId>`, which opens the
existing `WorkoutBuilder` and then drops the parameter.

## Backup

`weeklyPlan` module; `backupVersion` stays 1. A backup made before this feature has
no such field, so restoring it leaves the current plan as is.

Checks: `e2e/weekly-plan.spec.ts`.
