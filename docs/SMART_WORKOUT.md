# Active workout screen

`WorkoutBuilder` with `WorkoutHeader` (name, time, progress, autosave) and
`WorkoutDock` (rest timer, finish). This supersedes the hero, collapse and finish
layouts in the older `ACTIVE_WORKOUT_*` docs. Reordering is unchanged.

## Sets

The "העתק" column shows the previous performance (`lastPerformance`) of the set with
the same number. Tapping it fills weight and reps and never marks the set as done.
It is disabled on completed sets, and the column is absent for a first-time exercise.

## Exercise navigation

The active exercise is open and the others are collapsed. Active means the exercise
last opened, else the first unfinished one. Completing an exercise moves to the next
unfinished one, wrapping back to skipped ones. A card opened or closed by hand stays
that way, except that moving on to a card opens it. None of this is stored.

## Time

Only timestamps are stored, so backgrounding or closing the app doesn't skew anything.

- **Workout time:** `startedAt` in the draft. Time away counts, unless the draft was
  untouched for over 3 hours; then the clock continues from where it stopped. It is
  not saved to history.
- **Rest timer** (`lib/rest-timer.ts`): `rest` in the draft, holding `endsAt` while
  running or `pausedMs` while paused. A rest that ended while the app was closed is
  dropped. There is no notification while the app is in the background.
- **Rest bar:** the dock shows no time while idle, only settings and finish. A rest adds a row above them with the countdown, progress, pause and ±15 s
  (`adjustRest`: this rest only, not the preference). When it ends it says so for 4
  seconds and hides. The next set is scrolled clear of the taller dock.
- **Start** is always automatic and has one call site, `toggleSet`: a filled set
  (weight or reps) going from unmarked to marked, including the last one listed,
  since sets are often added one at a time. There is no manual start and no setting
  to turn it off. Un-marking that set cancels the
  rest it started (`rest.forSet`). Taps within 400 ms of the screen or a rest
  control appearing are ignored (`useGhostTapGuard`): a double-tap that opened the
  workout used to land on them.
- **End alert** (`lib/rest-alert.ts`): a beep and, where supported, vibration, once per
  rest. It is skipped if the app was suspended and the rest ended over 5 seconds ago.
- **Rest preferences:** `Settings.restTimer` (`seconds`, `sound`, `vibrate`).
  Default: 90 seconds, sound and vibration on. A stored `autoStart` is ignored.

## Saving

Autosave runs 400 ms after a change; pending edits are written when the app is hidden
or left. The header shows "לא נשמר" if the device refuses the write. Finishing asks for
confirmation only while sets are unmarked, because the button is always in reach.
The stored `WorkoutSession` shape is unchanged.

## Backup

No new modules or keys: `startedAt` and `rest` travel with the draft, `restTimer` with
settings. All are optional, so older backups and drafts still load.

Checks: `e2e/smart-workout.spec.ts`. The browser scripts
`scripts/qa-workout-{collapse,draft,reorder,session}.mjs` describe the earlier layout
and need updating before use.
