# Installing Yuval Fit OS on your phone (PWA)

Yuval Fit OS is a **mobile-first web app** with PWA installability. You can add
it to your Android home screen and run it full-screen like a native app — while
updates stay 100% web-based (no rebuilding/reinstalling).

> **Requirement:** Chrome on Android can only install a PWA when the app is
> served over **HTTPS** (or `http://localhost`). A plain `http://` address on
> your Wi-Fi/LAN will **not** offer install or run the service worker. So for
> phone testing you need an HTTPS URL — easiest is a quick deploy or a tunnel.

---

## Option A — Deploy (recommended, gives a stable HTTPS URL)

1. Push this repo to GitHub.
2. Import it at [vercel.com/new](https://vercel.com/new) (framework auto-detected
   as Next.js — no config needed), or run `npx vercel` from the project root.
3. Open the resulting `https://…vercel.app` URL in **Chrome on Android**.

Every `git push` redeploys; just refresh the app on your phone to get the update.

## Option B — Quick tunnel to your local machine

Run a **production** build (the service worker is only active in production):

```bash
npm run build
npm start            # serves on http://localhost:3000
```

Then expose it over HTTPS with a tunnel, e.g.:

```bash
npx localtunnel --port 3000
# or: ngrok http 3000
```

Open the `https://…` tunnel URL in Chrome on Android.

---

## Add it to the home screen

1. Open the HTTPS URL in **Chrome on Android**.
2. Tap the **⋮** menu (top-right).
3. Tap **“Install app”** (or **“Add to Home screen”**).
4. Confirm. The **Y** icon appears on your home screen.
5. Launch it — it opens **standalone** (no browser chrome), respects light/dark,
   and uses the safe areas (notch / home indicator).

If you don’t see “Install app”, make sure you’re on HTTPS and reload once.

---

## Offline use and updates

`service-worker/sw.js` is the source. After every build `scripts/sw-build.mjs` writes
`public/sw.js` (gitignored): the same file with that build's pages and scripts listed on top.

- **Each build is stored whole**, about 2 MB, right after the first visit: every page
  except single exercises, every script and font. The new worker takes over only when all
  of it is stored, so a failed update leaves the working version as it was. The build
  before it is kept for tabs that still run it.
- **Pages** come from the network, or from the stored copy after 2.5 seconds, a failure or
  a server error. For 30 seconds after that, stored copies are used without waiting.
- **Exercise pages** are stored when they are opened (the last 60) and carried over by
  updates. A page that isn't stored shows `/offline` under its own address, never another
  screen.
- **Images** are stored as they are seen (the last 400). Missing ones show a placeholder.
- The food catalog is part of the scripts, and barcode products are user data, so both work
  offline. New barcodes and photo analysis need a connection and say so.
- Never stored: anything but GET, other sites, `/api/`, or requests with an
  `Authorization` header.

One stored copy serves every query of a page, so **pages must read the query in the
browser** (`useSearchParams`), not on the server.

User data is in `localStorage`, which the worker can't reach. An update never reloads the
page or touches that data.

`lib/offline-status.ts` asks for persistent storage once there is data (in Firefox, which
shows a question, only from the backup screen). `/backup` shows the browser's real answer.
Today suggests a backup 30 days after the last one, or 7 days after the first entry
(`lib/backup-reminder.ts`).

Tests: `e2e/offline.spec.ts`.

To force a clean slate during development, open Chrome DevTools →
**Application → Service Workers → Unregister**, then reload.

---

## What’s included

- `app/manifest.ts` → served at `/manifest.webmanifest` (name, icons, colors,
  `display: standalone`, RTL).
- `public/icons/*` → 192/512 icons, plus **maskable** variants for Android’s
  adaptive icon shapes. Regenerate with `node scripts/gen-icons.mjs`.
- `app/icon.png` + `app/apple-icon.png` → favicon and iOS touch icon.
- `service-worker/sw.js` + `components/ServiceWorkerRegister.tsx` → the service
  worker (registered in production only).

> Native packaging (Capacitor / APK) is intentionally **not** part of this phase.
> It can come later, once the product is stable.
