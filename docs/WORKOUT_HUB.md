# Workout hub

`/workouts` has three tabs. The active one is in the URL, so other screens can link
to it: none (this week), `?tab=templates`, `?tab=history`.

- **השבוע שלי** (`TodayActions` + `WeeklyPlanCard`): what to do now, then the
  recurring week. Priority: resume the unsaved workout → today's planned workout →
  free workout. A free workout is always offered. After a save, the hub returns here
  and `WorkoutCompletionCard` replaces the actions until dismissed.
- **תבניות** (`TemplateRow`): start, edit, delete (with confirmation), create.
  When the training profile is complete, the template it matches is marked
  "מומלץ לך"; starting it behaves like the former recommendation card.
- **היסטוריה** (`WorkoutHistory`): one row per workout; expanding it shows the
  exercises, "פרטים ועריכה", save-as-template and delete. "שכפל אימון אחרון" sits
  above the list. Workouts with no completed sets carry an amber label.

An unsaved workout can be resumed or discarded from every tab: in `TodayActions` on
the weekly tab, in `DraftResumeBar` elsewhere.

The tabs are hidden while `WorkoutBuilder` or `TemplateEditor` is open.

## Saved workouts

`?tab=history&workout=<id>` opens `WorkoutDetail`: every set as recorded, totals from
`lib/workout-metrics.ts`, and the duration. `WorkoutEditor` changes the name, date (up
to today), exercises and sets. Nothing is stored until "שמירת שינויים".

- `updateWorkout` replaces the record by id, in place. It never adds one, and keeps
  `templateId` (so the weekly plan still matches), the duration and unknown fields.
- Exercises no longer in the library, set notes and sets without a completion mark stay
  as they were unless edited.
- Completion of planned days is derived from history, so changing a workout's date can
  change which day it completes.
- Unsaved edits, also of a template, have no draft, so leaving asks first (`lib/use-unsaved-guard.ts`): browser
  Back, in-app links, and the browser's own prompt on reload or close. Not covered:
  jumping several history entries at once, and closing on browsers without
  `beforeunload` prompts (iOS).

`WorkoutSession.durationMs` (optional) is stored when a workout is finished, using the
same clock as the header: breaks of over three hours are left out. It is absent, and
shown as "לא תועד", on older records and on drafts that had no start time. Backups carry
it as is; the backup version is unchanged.

Gym attendance is reached from More; the training profile from Settings and More.
`PersonalPathCard` and `WorkoutRecommendationCard` are no longer rendered.

This supersedes the layouts in `WORKOUTS_CLARITY_PASS.md`, `PERSONAL_PATH_V1.md`,
`WORKOUT_RECOMMENDATION_V1.md` and `WORKOUT_HISTORY_PROGRESS_POLISH.md`. Storage keys
are unchanged.

Checks: `e2e/workout-hub.spec.ts`, `e2e/workout-editing.spec.ts`.
