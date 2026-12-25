"use client";

import { useSyncExternalStore } from "react";
import { todayISO } from "./utils";

/** Timers stop while a device sleeps, so the wait for midnight is split up. */
const MAX_WAIT_MS = 60_000;

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function check(): void {
  listeners.forEach((listener) => listener());
  schedule();
}

function schedule(): void {
  clearTimeout(timer);
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  timer = setTimeout(check, Math.min(midnight.getTime() - now.getTime() + 20, MAX_WAIT_MS));
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    schedule();
  }
  return () => {
    listeners.delete(callback);
    if (listeners.size > 0) return;
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", check);
    clearTimeout(timer);
  };
}

/**
 * Today's local date. The component, and what it renders, updates at midnight and when
 * the app is opened again on another day.
 */
export function useToday(): string {
  return useSyncExternalStore(subscribe, todayISO, todayISO);
}
