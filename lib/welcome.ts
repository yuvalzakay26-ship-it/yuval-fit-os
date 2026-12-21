"use client";

// Client-side-only welcome screen state for Yuval Fit OS.
//
// This is NOT auth or access control. The app opens directly on the dashboard;
// the intro screen shows only when it is explicitly re-opened from Settings
// ("הצג מסך פתיחה"), and stays until dismissed.
//
// All welcome state is funneled through here (mirroring storage.ts) so the
// component and the Settings action stay in sync via useSyncExternalStore.

import { useSyncExternalStore } from "react";

/**
 * localStorage key: "0" = re-opened from Settings, show it. "1" (seen) or missing
 * (new visitor) = go straight into the app.
 */
export const WELCOME_KEY = "yfos:welcome-seen:v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/**
 * Whether the welcome screen should stay hidden. Fails open: if storage is
 * unavailable or throws, the user goes straight into the app.
 */
export function readWelcomeSeen(): boolean {
  if (!isBrowser()) return true;
  try {
    return window.localStorage.getItem(WELCOME_KEY) !== "0";
  } catch {
    return true;
  }
}

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** Enter the app and remember that the welcome screen has been seen. */
export function markWelcomeSeen(): void {
  if (isBrowser()) {
    try {
      window.localStorage.setItem(WELCOME_KEY, "1");
    } catch {
      // Storage unavailable — the in-memory notify still lets this session in;
      // the welcome screen may reappear on next load, which is harmless.
    }
  }
  notify();
}

/** Show the welcome screen again (Settings action). */
export function resetWelcome(): void {
  if (isBrowser()) {
    try {
      window.localStorage.setItem(WELCOME_KEY, "0");
    } catch {
      // Ignore — worst case the screen simply doesn't reappear.
    }
  }
  notify();
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  // Reflect a reset/entry performed in another tab.
  const onStorage = (event: StorageEvent) => {
    if (event.key === WELCOME_KEY || event.key === null) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Reactive welcome state. The SSR / first-hydration snapshot is `true`, so the
 * server HTML is the app itself and the intro can never flash on open.
 */
export function useWelcomeSeen(): boolean {
  return useSyncExternalStore(subscribe, readWelcomeSeen, () => true);
}
