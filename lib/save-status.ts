// What the user must know about saving: changes the device refused, which can be tried
// again, and stored data that couldn't be read and was set aside. In memory only.
// Shown by components/layout/StorageNotice.

import { useSyncExternalStore } from "react";

export interface SaveStatus {
  /** Some changes were not stored and can be retried. */
  failed: boolean;
  /** Unreadable data was kept as a copy instead of being overwritten. */
  preserved: boolean;
}

const OK: SaveStatus = { failed: false, preserved: false };
let status = OK;
/** Latest failed attempt per change, so repeated taps don't pile up. */
const failed = new Map<string, () => boolean>();
const listeners = new Set<() => void>();

function update(preserved: boolean): void {
  status = { failed: failed.size > 0, preserved };
  listeners.forEach((listener) => listener());
}

/**
 * Run a change that returns whether it was stored. If it wasn't, the user is told and can
 * retry it. `key` identifies the change: a later success with the same key replaces it.
 */
export function saveOrRetry(key: string, change: () => boolean): boolean {
  const saved = change();
  if (!saved) failed.set(key, change);
  else if (!failed.delete(key)) return true;
  update(status.preserved);
  return saved;
}

export function retryFailedSaves(): void {
  for (const [key, change] of [...failed]) {
    if (change()) failed.delete(key);
  }
  update(status.preserved);
}

export function dismissSaveStatus(): void {
  failed.clear();
  update(false);
}

export function reportPreserved(): void {
  update(true);
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function useSaveStatus(): SaveStatus {
  return useSyncExternalStore(subscribe, () => status, () => OK);
}
