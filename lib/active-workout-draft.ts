"use client";

// Local, in-progress draft of the *active workout session* (Phase 3.xx).
//
// This protects data the user has entered into the Active Workout / Workout
// Builder before they press the final `סיים ושמור אימון`. It is deliberately
// SEPARATE from the saved workout history:
//
//   • Auto-save draft  → a single recoverable slot for the in-progress session.
//   • `סיים ושמור אימון` → officially appends a WorkoutSession to history.
//
// The draft lives under its own localStorage key and never touches the workout
// history key (`yfos:workouts`) or its payload shape. There is at most ONE
// draft at a time. Reading/writing is fail-safe: a corrupt or partial draft is
// ignored, and a failed write never throws into the workout screen.
//
// A small reactive layer (useSyncExternalStore) mirrors `lib/welcome.ts` /
// `lib/fitness-store.ts` so components observe the draft SSR-safely (server
// snapshot is null; the real value swaps in after hydration) and stay in sync
// when it is written or cleared from anywhere in the same tab.
//
// See `docs/ACTIVE_WORKOUT_DRAFT_AUTOSAVE.md`.

import { useSyncExternalStore } from "react";
import type { WorkoutExerciseEntry } from "./fitness-types";
import { completedSets } from "./workout-metrics";
import { defineStored, isRecord, readJSON, writeJSON } from "./local-store";
import { type RestTimer, restoreRest } from "./rest-timer";
import { toISODate } from "./utils";

/** Dedicated draft key — intentionally distinct from `yfos:workouts`. */
export const ACTIVE_WORKOUT_DRAFT_KEY = "yfos:active-workout-draft:v1";

const DRAFT_VERSION = 1;

/**
 * The persisted draft. Shape mirrors the builder's in-memory session state
 * (`title` + `entries`) so restoring is a direct hydrate — no transform of the
 * kg/reps/completed/order data. `updatedAt` is a full ISO timestamp.
 */
export interface ActiveWorkoutDraft {
  version: number;
  updatedAt: string;
  title: string;
  entries: WorkoutExerciseEntry[];
  /**
   * The id the workout gets when it is finished, so that saving again after a failure
   * replaces it instead of adding it twice. Absent on drafts from older versions.
   */
  sessionId?: string;
  /** Template the session was started from (see `WorkoutSession.templateId`). */
  templateId?: string;
  /** When the workout began (epoch ms). Absent on drafts from older versions. */
  startedAt?: number;
  /** `startedAt` is only when an older draft was reopened, not a real start. */
  startedAtUnknown?: boolean;
  /**
   * The local date the workout began (YYYY-MM-DD), once it differs from `startedAt`'s:
   * that one moves forward by the time a workout was abandoned.
   */
  startedOn?: string;
  /** The rest timer, if one is running or paused. */
  rest?: RestTimer;
}

/** The slice of builder state the draft captures (and restores). */
export interface ActiveWorkoutSessionState {
  title: string;
  entries: WorkoutExerciseEntry[];
  sessionId?: string;
  templateId?: string;
  startedAt?: number;
  startedAtUnknown?: boolean;
  startedOn?: string;
  rest?: RestTimer | null;
}

/** A longer break than this means the workout was left, not that it went on. */
const ABANDONED_AFTER_MS = 3 * 60 * 60 * 1000;

/** Minimal structural validation so a corrupt/legacy blob is ignored, not trusted. */
function isValidDraft(value: unknown): value is ActiveWorkoutDraft {
  if (!value || typeof value !== "object") return false;
  const d = value as Record<string, unknown>;
  return (
    typeof d.title === "string" &&
    typeof d.updatedAt === "string" &&
    Array.isArray(d.entries) &&
    d.entries.every(
      (e) => isRecord(e) && typeof e.exerciseId === "string" && Array.isArray(e.sets),
    )
  );
}
defineStored(ACTIVE_WORKOUT_DRAFT_KEY, isValidDraft);

/* ------------------------- A draft that isn't stored -------------------------
   When the device refuses the draft it is kept here, and everything that reads the
   draft gets this newer copy. So moving around the app never loses it; only closing or
   reloading does, which is why the browser is asked to confirm that. */

let unsaved: ActiveWorkoutDraft | null = null;
/** The builder that wrote `unsaved` is closed, so no screen shows its state. */
let unsavedLeft = false;

const confirmUnload = (e: BeforeUnloadEvent) => e.preventDefault();
/** Last chance before a phone ends the hidden app. */
const retryWhenHidden = () => {
  if (document.visibilityState === "hidden") retryUnsavedWorkoutDraft();
};

function setUnsaved(draft: ActiveWorkoutDraft | null, left: boolean): void {
  if (draft && !unsaved) {
    window.addEventListener("beforeunload", confirmUnload);
    document.addEventListener("visibilitychange", retryWhenHidden);
  } else if (!draft && unsaved) {
    window.removeEventListener("beforeunload", confirmUnload);
    document.removeEventListener("visibilitychange", retryWhenHidden);
  }
  unsaved = draft;
  unsavedLeft = draft !== null && left;
}

/** The draft that exists only in memory, or null when the current one is stored. */
export function getUnsavedWorkoutDraft(): ActiveWorkoutDraft | null {
  return unsaved;
}

export function retryUnsavedWorkoutDraft(): boolean {
  return !unsaved || saveActiveWorkoutDraft(unsaved, unsavedLeft);
}

/** The stored draft was replaced from outside (a restored backup): use that one. */
export function reloadActiveWorkoutDraft(): void {
  setUnsaved(null, false);
  invalidate();
  notify();
}

/** Read the current draft, or null when absent/unreadable/invalid. Never throws. */
export function getActiveWorkoutDraft(): ActiveWorkoutDraft | null {
  if (unsaved) return unsaved;
  const parsed = readJSON<ActiveWorkoutDraft | null>(ACTIVE_WORKOUT_DRAFT_KEY, null);
  if (!parsed) return null;
  return {
    version: typeof parsed.version === "number" ? parsed.version : DRAFT_VERSION,
    updatedAt: parsed.updatedAt,
    title: parsed.title,
    entries: parsed.entries,
    sessionId: typeof parsed.sessionId === "string" ? parsed.sessionId : undefined,
    templateId: typeof parsed.templateId === "string" ? parsed.templateId : undefined,
    startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : undefined,
    startedAtUnknown: parsed.startedAtUnknown === true || undefined,
    startedOn:
      typeof parsed.startedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.startedOn)
        ? parsed.startedOn
        : undefined,
    rest: parsed.rest,
  };
}

/**
 * Persist the draft. Fail-safe: a full/blocked storage never crashes the screen,
 * it returns false and the draft stays in memory. `left`: the builder is closing.
 */
export function saveActiveWorkoutDraft(draft: ActiveWorkoutDraft, left = false): boolean {
  const saved = writeJSON(ACTIVE_WORKOUT_DRAFT_KEY, draft);
  setUnsaved(saved ? null : draft, left);
  invalidate();
  notify();
  return saved;
}

/** Delete the draft slot. Used after a successful final save or explicit discard. */
export function clearActiveWorkoutDraft(): void {
  setUnsaved(null, false);
  writeJSON(ACTIVE_WORKOUT_DRAFT_KEY, null);
  invalidate();
  notify();
}

/**
 * Is this draft worth surfacing? Prevents empty/stale-draft noise: a freshly
 * opened blank builder (no title, no exercises) is NOT meaningful, so it never
 * creates a draft or a restore prompt. A draft becomes meaningful once it holds
 * at least one exercise entry OR a non-empty (non-default) title.
 */
export function hasMeaningfulWorkoutDraft(
  draft: ActiveWorkoutDraft | null,
): boolean {
  if (!draft) return false;
  if (Array.isArray(draft.entries) && draft.entries.length > 0) return true;
  if (typeof draft.title === "string" && draft.title.trim().length > 0)
    return true;
  return false;
}

/** Build a draft from the builder's current session state (stamps `updatedAt`). */
export function toActiveWorkoutDraft(
  state: ActiveWorkoutSessionState,
): ActiveWorkoutDraft {
  return {
    version: DRAFT_VERSION,
    updatedAt: new Date().toISOString(),
    title: state.title,
    entries: state.entries,
    sessionId: state.sessionId,
    templateId: state.templateId,
    startedAt: state.startedAt,
    startedAtUnknown: state.startedAtUnknown || undefined,
    startedOn: state.startedOn,
    rest: state.rest ?? undefined,
  };
}

/**
 * Reduce a stored draft back to the builder's session-state slice for restore.
 * Time away counts towards the workout unless it was abandoned for hours, in
 * which case the clock continues from where it was left. The date stays the one the
 * workout began on, unless it was abandoned before any set was done.
 */
export function fromActiveWorkoutDraft(
  draft: ActiveWorkoutDraft,
  now: number = Date.now(),
): ActiveWorkoutSessionState {
  const entries = Array.isArray(draft.entries) ? draft.entries : [];
  let { startedAt, startedOn } = draft;
  if (startedAt !== undefined) {
    const today = toISODate(new Date(now));
    if (!draft.startedAtUnknown) startedOn ??= toISODate(new Date(startedAt));
    const away = now - Date.parse(draft.updatedAt);
    if (away > ABANDONED_AFTER_MS) {
      startedAt += away;
      if (!entries.some((e) => completedSets(e.sets).length > 0)) startedOn = today;
    }
    startedAt = Math.min(startedAt, now);
    if (startedOn && startedOn > today) startedOn = today;
  }
  return {
    title: typeof draft.title === "string" ? draft.title : "",
    entries,
    sessionId: draft.sessionId,
    templateId: draft.templateId,
    startedAt,
    startedAtUnknown: draft.startedAtUnknown || startedAt === undefined,
    startedOn,
    rest: restoreRest(draft.rest, now),
  };
}

/* ---------------------------- Reactive layer ---------------------------- */
// Mirrors `lib/welcome.ts`: a cached snapshot (so useSyncExternalStore gets a
// stable reference until the draft actually changes) plus a listener set that
// save/clear notify. Same-tab writes notify directly; other tabs come in via
// the `storage` event.

let cache: ActiveWorkoutDraft | null = null;
let cacheValid = false;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function invalidate(): void {
  cacheValid = false;
}

function snapshot(): ActiveWorkoutDraft | null {
  if (!cacheValid) {
    cache = getActiveWorkoutDraft();
    cacheValid = true;
  }
  return cache;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === ACTIVE_WORKOUT_DRAFT_KEY || event.key === null) {
      invalidate();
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
 * Reactive current draft. SSR / first-hydration snapshot is `null` (matching the
 * server HTML); the real client value swaps in right after mount, and updates
 * whenever the draft is saved or cleared anywhere in this tab.
 */
export function useActiveWorkoutDraft(): ActiveWorkoutDraft | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** An unstored draft whose builder is closed, for the app-wide notice. */
export function useLeftUnsavedDraft(): ActiveWorkoutDraft | null {
  return useSyncExternalStore(
    subscribe,
    () => (unsavedLeft ? unsaved : null),
    () => null,
  );
}

const NOOP_SUBSCRIBE = () => () => {};

/**
 * Whether we are running on the client (post-hydration). `false` during SSR and
 * the hydration render, `true` afterwards — without any setState-in-effect, so
 * it is safe to use as a one-time gate before reading localStorage in render.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    NOOP_SUBSCRIBE,
    () => true,
    () => false,
  );
}
