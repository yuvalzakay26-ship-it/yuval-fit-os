# Public Access — No Authentication (current)

**Decision (2026-12-21):** Yuval Fit OS remains a personal project, but the app is
**publicly accessible without authentication for now**. This replaces the Phase 1
"owner-only sign-in" direction, which was built locally and never shipped
([`archive/OWNER_AUTH.md`](archive/OWNER_AUTH.md)). This document is the source of
truth for access.

## Behaviour

- No sign-in, password recovery, registration, guest mode, admin UI or access gate.
- The app opens **directly on the dashboard** (`/`) with nothing on top of it.
- The welcome screen shows only when re-opened from Settings ("הצג מסך פתיחה").
- The optional training-profile invitation is kept, but never covers the
  dashboard: it can appear once per session on another screen while no profile
  exists, and is dismissed with "לא עכשיו".

## Where data lives

| Data | Location | Who can see it |
| --- | --- | --- |
| Workouts, nutrition, water, supplements, gym, profile, settings | The browser's `localStorage` on that device | Only that browser |
| App shell, exercise/food/recipe libraries | Public static output | Everyone — contains no user data |

Every visitor gets their own empty local app. Nothing is uploaded, and there is no
shared or cloud storage. Anyone using the *same* browser profile can see its data.
Moving between devices is done with Backup & Restore (`BACKUP_RESTORE.md`).

**No storage key was removed or renamed.** Auth leftovers on old devices
(`sb-*-auth-token`, retired `yfos:` gate keys) are ignored, not deleted.

## Inactive on purpose

- **Supabase (auth + cloud sync):** `lib/supabase/client.ts` is not imported by
  anything, so it is not in the browser bundle and the app makes no Supabase
  request. The environment variables are unused by the UI. The database keeps only
  its old access tables (`supabase/beta-access.sql`), protected by RLS; it holds no
  fitness data.
- **AI nutrition endpoint** (`/api/nutrition/analyze-photo`), two locks:
  1. off unless `NUTRITION_AI_ENABLED=1` **and** a key are both set (neither is);
  2. even then, `lib/server/owner-auth.ts` rejects any POST without a verified
     owner token (401). The public app never sends one, so an environment change
     alone cannot open a paid anonymous endpoint.

## Rules while the app is public

- Never add an API route or shared store that returns or accepts personal data
  without authentication.
- Never render personal data on the server or commit it — the GitHub repository is
  public too.
- Re-enabling auth, cloud sync or AI needs an explicit decision and a doc update.

## Tests

`e2e/public-access.spec.ts` (360px + 390px): direct dashboard entry, no auth UI, no
external requests, local data preserved, anonymous AI requests rejected.
`e2e/ai-endpoint-disabled.spec.ts`: a key alone never enables AI.
`e2e/service-worker.spec.ts`: API responses are never cached.
