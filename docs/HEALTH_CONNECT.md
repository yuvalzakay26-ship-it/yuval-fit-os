# Health Connect: Phase 1 proof of concept

A small Android app in `android/` that does two separate things:

| Icon | What it does |
| --- | --- |
| **Fit OS** | Opens `https://yuval-fit-os.vercel.app/` in Chrome as a Trusted Web Activity (TWA) |
| **Fit OS Steps** | Native diagnostics: daily step totals for the last 7 days |

The two are not connected yet. Step data never reaches the website in this phase.
The web app is unchanged apart from one static file, `public/.well-known/assetlinks.json`.

## Decisions that must not be undone by accident

- **Exact origin.** Chrome keys localStorage by origin, so `launch_url` must stay on the
  production origin. A preview URL or another domain opens an empty app.
- **Chrome only.** The data is in Chrome's storage. `LAUNCHING_BROWSER` pins Chrome, and if
  Chrome is missing the user gets a dialog instead of another browser with empty storage.
- **Aggregate reads only, with no source filter.** This is what makes Health Connect remove
  duplicate phone, watch and Samsung Health steps using the user's source priority.
- **"no data" is not 0.**
- **One permission:** `READ_STEPS`. The app has no `INTERNET` permission.

## Build

Requires Android Studio (for its JDK) and the Android SDK. In PowerShell, from `android/`:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat :app:testReleaseUnitTest :app:lintRelease :app:assembleRelease
```

Output: `android/app/build/outputs/apk/release/app-release.apk` (not in Git).

## Signing

The key and its passwords are in `%USERPROFILE%\.yuval-fit-os-signing\`, outside the repo.
**Back that folder up privately.** Without it, updates cannot be installed over the existing
app, and `assetlinks.json` needs a new fingerprint. The fingerprint itself is public.

## Install

1. In the current PWA, export a backup (the `/backup` screen) and keep the file.
2. Deploy the site so that `/.well-known/assetlinks.json` is live. Without it the app still
   works, but Chrome shows an address bar.
3. Copy the APK to the phone and open it from My Files. Allow installing from that source if
   asked. If One UI blocks it, turn off Auto Blocker during the install, then turn it on again.
4. Keep the existing PWA installed. Both can exist side by side.

> When the Android app is uninstalled or its data is cleared, Chrome may offer to clear the
> website's data too. **Decline**: that is the real Fit OS data.

## Verify on the phone

1. **Fit OS** opens with no address bar, and existing workouts and nutrition are there.
2. Add a harmless entry in Fit OS. It also appears in the old PWA, and the reverse.
3. Repeat step 1 with Samsung Internet as the default browser, if it normally is.
4. **Fit OS Steps** asks for Steps only. After allowing it, 7 days are listed.
5. Compare several *completed* days with the Health Connect totals. Samsung Health's own
   screen may differ, because it uses its own merging rules.
6. Change the source order in Health Connect, return, and check the totals follow it.
7. Remove access in Health Connect. The screen returns to "not allowed" without crashing.

Address bar still showing after the deploy: Chrome may have cached the failed check. Force
stop Chrome and reopen. Do not clear Chrome's data.

## Phase 2 plan: verified postMessage (not implemented)

Health data must not go through URLs: they end up in history, server logs and referrers.

1. **Prove identity.** Add `delegate_permission/common.use_as_origin` to `assetlinks.json`.
   Call `warmup`, then `validateRelationship(RELATION_USE_AS_ORIGIN, origin)`, and continue
   only if the result is true.
2. **Keep the session.** The stock `LauncherActivity` finishes once Chrome opens. Supply a
   `TwaLauncher.SessionProvider` that keeps the `CustomTabsSession`, and declare
   `PostMessageService`.
3. **Open the channel** after `NAVIGATION_FINISHED`, with source and target origin both set
   to the exact production origin (never `*`). The app must send first; the page replies on
   the received `MessagePort`.
4. **First message is a hello with no health data.** The page checks `event.origin` against
   the value confirmed on the device, takes `event.ports[0]`, and asks for steps when needed.
5. **Small versioned protocol**, strictly validated on both sides:
   - web to app: `{ v: 1, type: "steps.request", id }`
   - app to web: `{ v: 1, type: "steps.result", id, days: [{ date, count | null }] }`
   - app to web: `{ v: 1, type: "steps.error", id, code }`
   The app accepts nothing else and returns daily totals only. Sources stay native.
6. **Degrade quietly.** Without a port (normal Chrome, the PWA, or Android having stopped
   the app) the web app behaves exactly as it does today.

To settle on the device first: the real `event.origin` value, and whether the channel
survives reloads and backgrounding. Still a product decision: whether the web app may store
step totals in localStorage, where they would also enter backup files.
