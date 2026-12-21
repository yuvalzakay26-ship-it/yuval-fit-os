> **ARCHIVED — never shipped.** This owner-only design was replaced before release by
> public access without authentication; see [`../PUBLIC_ACCESS.md`](../PUBLIC_ACCESS.md).
> Except for `lib/server/owner-auth.ts` (kept as a lock on the disabled AI route),
> the files it names are not in the codebase. Kept as a design reference only.

# Owner Auth — Private Single-User Architecture (Phase 1)

Yuval Fit OS is **permanently a private, single-user app** for its owner. There is
no public registration, no beta, no guest mode, no user approval workflow and no
admin UI. This document is the source of truth for how access works.

## How access works

| Layer | What enforces it |
| --- | --- |
| Sign-in | Supabase Auth **email + password** (`signInWithPassword`). The app never calls `signUp`, OAuth or magic-link sign-in. |
| Registration | **Disabled in the Supabase project** (Auth → "Allow new users to sign up" = off). Google provider disabled. See *Manual configuration*. |
| Owner identity | The owner is the user whose email has a row in `public.beta_admins` (legacy table name, kept so no existing record changes). RLS policy `read own admin row` lets a signed-in user read **only their own** row, so the check cannot be spoofed. **No email is hard-coded in the codebase.** |
| Client gate | `components/access/OwnerAuthGate.tsx` + `lib/owner-auth.ts` (`useOwnerAccess`). States: `unconfigured` (prod fails closed) · `loading` · `signed-out` · `recovery` · `checking` · `owner` · `not-owner` · `error`. |
| Server (API) | `lib/server/owner-auth.ts` → `verifyOwnerRequest`: validates the `Authorization: Bearer` Supabase token with `auth.getUser(jwt)` **and** checks the `beta_admins` row with that token. Used by `/api/nutrition/analyze-photo`. Anon key only — no service-role key anywhere. |

The app shell (HTML/JS) is public static output and contains **no user data**:
all fitness data lives in the device's `localStorage` (`lib/storage.ts`) and is
never sent to a server. The only server resource is the AI route, which is owner-
only and disabled by default.

## Sessions (PWA)

`lib/supabase/client.ts` persists the session in `localStorage` with
`autoRefreshToken` (PKCE flow), so the installed PWA reopens signed in across
launches. For **offline launches** the device remembers the last user id the
database confirmed as owner (`yfos:owner-verified:v1`); an explicit "not owner"
answer or sign-out clears it. It is a gate key: never backed up, not cleared by
"reset all data".

Sign-out (`signOut`) clears that marker **and all service-worker caches**. Local
fitness data is only cleared if the owner chooses "התנתק ונקה נתונים".

## Password reset / first password

"שכחתי סיסמה" calls `resetPasswordForEmail(email, { redirectTo: origin })`. The
email link returns to the same origin; Supabase fires `PASSWORD_RECOVERY` and the
gate shows **בחירת סיסמה חדשה** (min 10 characters). Because the flow is PKCE,
the link must be opened **in the same browser** that requested it. The response
is identical whether or not the email exists.

This is also how the owner's existing (formerly Google-only) account received
its first password — the same `auth.users` row, so the identity is preserved.

## Manual configuration (Supabase dashboard — owner only)

1. **Authentication → Sign In / Providers → Email**: enabled.
2. **Authentication → Sign In / Providers → Google**: **disabled**.
3. **Authentication → Settings → "Allow new users to sign up"**: **off**.
4. **Authentication → URL Configuration**: Site URL = the production URL;
   Redirect URLs include the production URL (and `http://localhost:3000` for
   local password resets).

## Database

`supabase/beta-access.sql` is the already-applied schema, kept for reference.
`beta_allowed_users`, `beta_access_requests` and the approve/reject functions are
**legacy and unused** — intentionally not dropped, so no record is destroyed.

## AI nutrition endpoint

Disabled by default. It turns on only when **both** `NUTRITION_AI_ENABLED=1` and
`NUTRITION_AI_API_KEY` (or `ANTHROPIC_API_KEY`) are set — and even then every POST
must come from the verified owner. `NUTRITION_AI_MOCK=1` is a QA-only seam
(deterministic fixture, no network). See `NUTRITION_PHOTO_ASSIST.md`.

## Testing seam

`NEXT_PUBLIC_BETA_DISABLE_GATE=1` (build-time, **never in production**) bypasses
the gate for local QA. Under it, post-entry surfaces treat the user as "entered"
only when the test key `yfos:test-entered:v1` is seeded (`e2e/fixtures.ts →
seedEntered`). `e2e/auth-entry.spec.ts` covers the real gate against a
gate-enabled build with every Supabase call mocked.

## Removed in Phase 1

Google OAuth · magic link UI · guest mode (`lib/guest-session.ts`) · beta welcome
notice · access requests + denied screen · `/admin/beta` + admin hub link ·
legacy client-side access-code gate and private-access notice · the public
phone/WhatsApp contact on `/privacy`.
