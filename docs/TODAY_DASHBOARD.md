# Today dashboard

Current source of truth for `/` (2026-12-21). One compact card per daily habit;
each card owns both its status and its action, so nothing on the page repeats.

1. **Greeting + date** — rendered after hydration, from the visitor's clock.
2. **Nutrition** (`TodayNutritionCard`) — calories, protein, carbs, fat, and
   "הוסף אוכל". "Remaining" appears only where a goal exists in `Settings`
   (calories, protein, each with a bar); carbs and fat have no goal field.
3. **Workout** (`TodayWorkoutCard`) — resume an unsaved draft, else today's
   planned workout ([`WEEKLY_PLAN.md`](WEEKLY_PLAN.md)), else today's completed
   workout (at least one completed set), else start.
4. **Water** (`WaterCard compact`) — the user's first 3 presets and the over-goal
   banners. Reset lives on the water screen and the Nutrition card.
5. **Supplements** (`SupplementsCard compact`) — checklist of all active items;
   hidden when none are configured.

`compact` is a layout option only; Nutrition uses the same cards without it.

Removed from Today: completion ring, next action, quick overview, quick actions,
gym check-in/out, daily summary, and the learn/progress cards. Gym attendance is
unchanged at `/gym` (linked from Workouts and More), including stored visits.

Checks: `e2e/today-command-center.spec.ts`, `qa/today-dashboard-check.mjs`.
