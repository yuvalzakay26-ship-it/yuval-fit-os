// Rest timer between sets. Only timestamps are stored, never a running count, so
// the remaining time is right after the app was in the background or closed.
// Pure functions; the state lives in the active-workout draft.

export const DEFAULT_REST_SECONDS = 90;
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600;
export const REST_STEP_SECONDS = 15;

/** Running timers have `endsAt`; paused ones have `pausedMs` (time left). */
export type RestTimer =
  | { seconds: number; endsAt: number }
  | { seconds: number; pausedMs: number };

export function clampRestSeconds(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_REST_SECONDS;
  }
  return Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, Math.round(value)));
}

export function startRest(seconds: number, now: number): RestTimer {
  return { seconds, endsAt: now + seconds * 1000 };
}

/** Milliseconds left: never negative, never more than the full duration. */
export function restRemaining(timer: RestTimer, now: number): number {
  const left = "endsAt" in timer ? timer.endsAt - now : timer.pausedMs;
  return Math.min(timer.seconds * 1000, Math.max(0, left));
}

export function pauseRest(timer: RestTimer, now: number): RestTimer {
  return { seconds: timer.seconds, pausedMs: restRemaining(timer, now) };
}

export function resumeRest(timer: RestTimer, now: number): RestTimer {
  return { seconds: timer.seconds, endsAt: now + restRemaining(timer, now) };
}

/** Back to the full duration. A paused timer stays paused. */
export function resetRest(timer: RestTimer, now: number): RestTimer {
  return "pausedMs" in timer
    ? { seconds: timer.seconds, pausedMs: timer.seconds * 1000 }
    : startRest(timer.seconds, now);
}

/** Read a stored timer; malformed or already finished ones are dropped. */
export function restoreRest(value: unknown, now: number): RestTimer | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const seconds = clampRestSeconds(v.seconds);
  let timer: RestTimer;
  if (typeof v.endsAt === "number") timer = { seconds, endsAt: v.endsAt };
  else if (typeof v.pausedMs === "number") timer = { seconds, pausedMs: v.pausedMs };
  else return null;
  return restRemaining(timer, now) > 0 ? timer : null;
}

/** `m:ss`, or `h:mm:ss` from one hour. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
