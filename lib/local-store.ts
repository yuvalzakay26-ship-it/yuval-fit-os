// The one place that writes user data to localStorage. A write either happens completely
// or changes nothing, and reports which. Stored data the app can't read is copied aside
// before anything replaces it. See docs/DATA_SAFETY.md.

import { reportPreserved } from "./save-status";

/** Copies of unreadable data: this + the original key + ":" + when it was set aside. */
export const UNREADABLE_PREFIX = "yfos:unreadable:";

type Check = (value: unknown) => boolean;
const checks = new Map<string, { readable: Check; complete: Check }>();

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Describe what a key holds. `readable`: the app can use the value at all. `complete`:
 * the app also uses every part of it, so writing it back loses nothing.
 */
export function defineStored(key: string, readable: Check, complete: Check = readable): void {
  checks.set(key, { readable, complete });
}

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : (window.localStorage ?? null);
  } catch {
    return null;
  }
}

export type Stored =
  | { state: "empty" }
  | { state: "ok"; value: unknown }
  | { state: "unreadable" };

function parse(key: string, raw: string | null, check: "readable" | "complete"): Stored {
  if (!raw) return { state: "empty" };
  try {
    const value: unknown = JSON.parse(raw);
    if (value === null) return { state: "empty" };
    return (checks.get(key)?.[check](value) ?? true)
      ? { state: "ok", value }
      : { state: "unreadable" };
  } catch {
    return { state: "unreadable" };
  }
}

export function readStored(key: string): Stored {
  try {
    return parse(key, browserStorage()?.getItem(key) ?? null, "readable");
  } catch {
    return { state: "empty" };
  }
}

export function readJSON<T>(key: string, fallback: T): T {
  const stored = readStored(key);
  return stored.state === "ok" ? (stored.value as T) : fallback;
}

/** Keep a copy of data the app can't fully read. Returns the new copy's key, if any. */
function preserve(storage: Storage, key: string, raw: string | null): string | null {
  if (raw === null || parse(key, raw, "complete").state !== "unreadable") return null;
  const prefix = `${UNREADABLE_PREFIX}${key}:`;
  for (let i = 0; i < storage.length; i++) {
    const other = storage.key(i);
    if (other?.startsWith(prefix) && storage.getItem(other) === raw) return null;
  }
  const copy = prefix + new Date().toISOString();
  storage.setItem(copy, raw);
  return copy;
}

/**
 * Store several values as one change; `null` removes the key. Returns false, with
 * everything as it was, when the device refuses any of them.
 */
export function writeMany(changes: ReadonlyArray<readonly [key: string, value: unknown]>): boolean {
  const storage = browserStorage();
  if (!storage) return false;
  const copies: string[] = [];
  const done: Array<{ key: string; before: string | null; growth: number }> = [];
  try {
    const writes = changes.map(([key, value]) => {
      const before = storage.getItem(key);
      const after = value === null || value === undefined ? null : JSON.stringify(value);
      return { key, before, after, growth: (after?.length ?? 0) - (before?.length ?? 0) };
    });
    for (const { key, before, after } of writes) {
      if (before === after) continue;
      const copy = preserve(storage, key, before);
      if (copy) copies.push(copy);
    }
    // Whatever frees room goes first.
    writes.sort((a, b) => a.growth - b.growth);
    for (const { key, before, after, growth } of writes) {
      if (after === null) storage.removeItem(key);
      else storage.setItem(key, after);
      done.push({ key, before, growth });
    }
  } catch {
    // A refused write leaves its old value in place, so only finished ones are undone,
    // the ones that grew first. The old values then always fit.
    try {
      for (const copy of copies) storage.removeItem(copy);
      for (const { key, before } of done.reverse()) {
        if (before === null) storage.removeItem(key);
        else storage.setItem(key, before);
      }
    } catch {
      // Storage became unavailable altogether.
    }
    return false;
  }
  if (copies.length > 0) reportPreserved();
  return true;
}

export interface UnreadableData {
  /** Where it is stored now, which also identifies it. */
  id: string;
  /** The key the data belongs to. */
  key: string;
  /** When it was set aside, or null while it is still in its original place. */
  setAside: string | null;
  /** The stored text, exactly as it is. */
  raw: string;
}

/** Every copy set aside, and whatever in `keys` can't be read right now. Read only. */
export function listUnreadable(keys: readonly string[]): UnreadableData[] {
  const storage = browserStorage();
  if (!storage) return [];
  const found: UnreadableData[] = [];
  try {
    for (const key of keys) {
      const raw = storage.getItem(key);
      if (raw !== null && parse(key, raw, "readable").state === "unreadable") {
        found.push({ id: key, key, setAside: null, raw });
      }
    }
    for (let i = 0; i < storage.length; i++) {
      const id = storage.key(i);
      if (!id?.startsWith(UNREADABLE_PREFIX)) continue;
      const [, key, setAside] =
        /^(.*):(\d{4}-\d\d-\d\dT[\d:.]+Z)$/.exec(id.slice(UNREADABLE_PREFIX.length)) ?? [];
      found.push({
        id,
        key: key ?? id.slice(UNREADABLE_PREFIX.length),
        setAside: setAside ?? null,
        raw: storage.getItem(id) ?? "",
      });
    }
  } catch {
    // Storage is unavailable: there is nothing to offer.
  }
  return found;
}

export const writeJSON = (key: string, value: unknown): boolean => writeMany([[key, value]]);

/** Delete for good, unreadable data and its copies included. Only for "reset all". */
export function eraseAll(keys: readonly string[]): boolean {
  const storage = browserStorage();
  if (!storage) return false;
  try {
    const copies = Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? "").filter(
      (key) => key.startsWith(UNREADABLE_PREFIX),
    );
    for (const key of [...keys, ...copies]) storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
