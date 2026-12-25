"use client";

import { useSyncExternalStore } from "react";

/**
 * How safe this browser keeps the data. "persistent": it won't delete it by itself to free
 * space. "temporary": it may. Deleting the site's data by hand removes it either way.
 */
export type StorageMode = "persistent" | "temporary" | "unsupported";

interface OfflineStatus {
  /** A whole version of the app is stored, so it opens without a network. */
  ready: boolean;
  storage: StorageMode;
}

/** Null until the browser has answered. */
let status: OfflineStatus | null = null;
const listeners = new Set<() => void>();

/** Written by public/sw.js once a version is completely stored. */
const READY = "/__offline-ready";

async function isReady(): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    return Boolean(registration?.active && (await caches.match(READY)));
  } catch {
    return false;
  }
}

async function storageMode(): Promise<StorageMode> {
  try {
    if (!navigator.storage?.persist || !navigator.storage.persisted) return "unsupported";
    return (await navigator.storage.persisted()) ? "persistent" : "temporary";
  } catch {
    return "unsupported";
  }
}

async function refresh(): Promise<void> {
  status = { ready: await isReady(), storage: await storageMode() };
  listeners.forEach((listener) => listener());
}

/** Ask the browser to keep the data. It decides, sometimes by asking the user. */
export async function requestPersistence(): Promise<void> {
  try {
    if ((await storageMode()) === "temporary") await navigator.storage.persist();
  } catch {
    // The status below tells what came of it.
  }
  await refresh();
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  void refresh();
  navigator.serviceWorker?.addEventListener("controllerchange", refresh);
  return () => {
    listeners.delete(callback);
    navigator.serviceWorker?.removeEventListener("controllerchange", refresh);
  };
}

export function useOfflineStatus(): OfflineStatus | null {
  return useSyncExternalStore(
    subscribe,
    () => status,
    () => null,
  );
}
