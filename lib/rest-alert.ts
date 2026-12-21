"use client";

// The end-of-rest alert: a short beep (Web Audio, no file to load) and vibration.

/** Later than this (the app was suspended), the moment has passed: stay quiet. */
const LATE_MS = 5000;

let context: AudioContext | null = null;
// The end time already alerted, so remounts and re-renders can't repeat it.
let alertedEnd: number | null = null;

/** Browsers only allow sound that was unlocked by a tap, so call this from one. */
export function unlockRestSound(): void {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") void context.resume().catch(() => {});
  } catch {
    // No Web Audio: the timer still works, silently.
  }
}

export function canVibrate(): boolean {
  return typeof navigator !== "undefined" && "vibrate" in navigator;
}

function beep(ctx: AudioContext): void {
  for (const delay of [0, 0.25, 0.5]) {
    const at = ctx.currentTime + delay;
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
    tone.connect(volume).connect(ctx.destination);
    tone.start(at);
    tone.stop(at + 0.2);
  }
}

/** Alert once for the rest that ended at `endsAt`. */
export function alertRestEnd(
  endsAt: number,
  { sound, vibrate }: { sound: boolean; vibrate: boolean },
): void {
  if (alertedEnd === endsAt) return;
  alertedEnd = endsAt;
  const late = () => Date.now() - endsAt > LATE_MS;
  if (late()) return;
  if (vibrate && canVibrate()) navigator.vibrate([200, 100, 200]);
  const ctx = context;
  if (sound && ctx) {
    // If sound is blocked, resume() waits for the next tap; don't beep then.
    void ctx.resume().then(() => {
      if (!late()) beep(ctx);
    }, () => {});
  }
}
