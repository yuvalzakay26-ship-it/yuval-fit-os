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
  exercises, save-as-template and delete. "שכפל אימון אחרון" sits above the list.

The tabs are hidden while `WorkoutBuilder` or `TemplateEditor` is open.

Gym attendance is reached from More; the training profile from Settings and More.
`PersonalPathCard` and `WorkoutRecommendationCard` are no longer rendered.

This supersedes the layouts in `WORKOUTS_CLARITY_PASS.md`, `PERSONAL_PATH_V1.md`,
`WORKOUT_RECOMMENDATION_V1.md` and `WORKOUT_HISTORY_PROGRESS_POLISH.md`. Data,
storage keys and backups are unchanged.

Checks: `e2e/workout-hub.spec.ts`.
