# Data safety

All data lives in this browser's `localStorage`. These rules keep it intact.

## Writing (`lib/local-store.ts`)

- Every store writes through `writeJSON` / `writeMany`. They return whether the change
  was stored; when they return false, nothing changed. `writeMany` applies several keys as
  one change and undoes the finished ones if the device refuses any.
- Each key registers what it holds with `defineStored`. A value that isn't valid JSON or
  has the wrong overall shape reads as empty. Before anything replaces it, it is copied to
  `yfos:unreadable:<key>:<time>` and the user is told. If the copy can't be stored, the
  write is refused. The same happens for lists the app reads entry by entry when it would
  drop some of the entries.

## Failed saves

- Forms stay open with their input and show `SaveError`; their save button is the retry.
- Single-tap changes go through `saveOrRetry` (`lib/save-status.ts`). `StorageNotice`
  then offers a retry on every screen. Pending retries are kept in memory only.
- A finished workout is announced, and its draft cleared, only once it is stored. Its id is
  chosen when the workout starts and kept in the draft (`sessionId`), so saving it again
  replaces it instead of adding a second one.

## A workout the device can't store

When the draft is refused, `lib/active-workout-draft.ts` keeps it in memory and every
reader of the draft gets that copy, so links, Back and other screens never lose it. Only
closing or reloading the app does:

- The browser is asked to confirm closing or reloading (phones may ignore this).
- The builder, and `StorageNotice` on every other screen, offer a retry and an export.
  Hiding the app also retries.
- The export is a normal backup file that holds only the draft. Restoring it brings the
  workout back and changes nothing else. A full backup includes the draft too.

## Unreadable data

The backup screen lists everything under `yfos:unreadable:`, and any module that can't be
read right now, and downloads each one as a text file, exactly as stored. Nothing
restores this data automatically, and the restore screen rejects such a file.

## The current day (`lib/use-today.ts`)

`useToday()` updates at midnight and when the app is opened again. Use it in any
screen that shows today. A day chosen in the diary is in the URL and stays as it is.

## Restore and reset

- `lib/backup-validation.ts` checks every module of a backup before anything is written.
- "Reset all data" also erases the unfinished workout and the `yfos:unreadable:` copies.

Tests: `e2e/data-safety.spec.ts`.
