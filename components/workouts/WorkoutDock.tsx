"use client";

import { useEffect, useState } from "react";
import { updateSettings, useSettings } from "@/lib/fitness-store";
import type { Settings } from "@/lib/fitness-types";
import { alertRestEnd, canVibrate, unlockRestSound } from "@/lib/rest-alert";
import {
  MAX_REST_SECONDS,
  MIN_REST_SECONDS,
  REST_STEP_SECONDS,
  type RestTimer,
  adjustRest,
  clampRestSeconds,
  formatClock,
  pauseRest,
  restRemaining,
  resumeRest,
} from "@/lib/rest-timer";
import { useGhostTapGuard } from "@/lib/use-ghost-tap-guard";
import { useNow } from "@/lib/use-now";
import { canWakeLock, useWakeLock } from "@/lib/use-wake-lock";
import { cn } from "@/lib/utils";
import {
  CheckIcon,
  PauseIcon,
  PlayIcon,
  SettingsIcon,
  SkipIcon,
} from "@/components/ui/icons";

/** How long "rest is over" stays before the timer hides itself. */
const DONE_MESSAGE_MS = 4000;

/** Ignores taps right after it appears: they were aimed at what it replaced. */
function GuardedButton({
  onClick,
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  onClick: () => void;
}) {
  const isGhostTap = useGhostTapGuard();
  return (
    <button
      type="button"
      onClick={() => {
        if (!isGhostTap()) onClick();
      }}
      {...props}
    />
  );
}

const TIMER_BUTTON =
  "tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[14px] font-bold tabular-nums disabled:opacity-40";
const QUIET = "bg-surface-raised text-foreground";

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 flex-1 items-center justify-between gap-3 text-[13.5px] font-semibold text-foreground">
      {label}
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="me-3 h-5 w-5 accent-[color:var(--accent-strength)] disabled:opacity-40 dark:[color-scheme:dark]"
      />
    </label>
  );
}

/** The countdown. When it ends it says so briefly, then closes itself. */
function RestBar({
  rest,
  sound,
  vibrate,
  onChange,
  onSkip,
  onEnd,
}: {
  rest: RestTimer;
  sound: boolean;
  vibrate: boolean;
  onChange: (rest: RestTimer | null) => void;
  onSkip: () => void;
  onEnd: (endsAt: number) => void;
}) {
  const now = useNow(250);
  const remaining = restRemaining(rest, now);
  const done = remaining === 0;
  const paused = "pausedMs" in rest;

  // A rest restored after a reload has no sound yet: any tap unlocks it.
  useEffect(() => {
    if (!sound) return;
    window.addEventListener("click", unlockRestSound);
    return () => window.removeEventListener("click", unlockRestSound);
  }, [sound]);

  useEffect(() => {
    if (!done || !("endsAt" in rest)) return;
    alertRestEnd(rest.endsAt, { sound, vibrate });
    onEnd(rest.endsAt);
  }, [done, rest, sound, vibrate, onEnd]);

  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => onChange(null), DONE_MESSAGE_MS);
    return () => clearTimeout(id);
  }, [done, onChange]);

  return (
    <section
      aria-label="טיימר מנוחה"
      className={cn(
        "animate-fade-in mb-2 overflow-hidden rounded-xl",
        done ? "bg-emerald-500/10" : "bg-[color:var(--accent-strength-soft)]",
      )}
    >
      <span className="sr-only" role="status">
        {done ? "המנוחה הסתיימה" : ""}
      </span>
      {done ? (
        <p
          aria-hidden="true"
          className="flex h-14 items-center justify-center gap-2 text-[15px] font-bold text-emerald-700 dark:text-emerald-400"
        >
          <CheckIcon className="h-5 w-5" /> המנוחה הסתיימה
        </p>
      ) : (
        <div className="flex h-14 items-center gap-1.5 px-1.5">
          <div className="me-auto ps-1.5">
            <span className="block whitespace-nowrap text-[11.5px] font-semibold leading-none text-muted">
              {paused ? "מנוחה מושהית" : "מנוחה"}
            </span>
            <span
              role="timer"
              aria-label="זמן מנוחה"
              className={cn(
                "mt-0.5 block text-[28px] font-extrabold leading-none tabular-nums",
                paused ? "text-muted" : "text-[color:var(--accent-strength)]",
              )}
            >
              {formatClock(Math.ceil(remaining / 1000))}
            </span>
          </div>
          <GuardedButton
            aria-label="הפחת 15 שניות"
            // Ending the rest is what "skip" is for.
            disabled={remaining <= REST_STEP_SECONDS * 1000}
            onClick={() => onChange(adjustRest(rest, -REST_STEP_SECONDS, Date.now()))}
            className={cn(TIMER_BUTTON, QUIET)}
          >
            <span dir="ltr">−{REST_STEP_SECONDS}</span>
          </GuardedButton>
          <GuardedButton
            aria-label={paused ? "המשך מנוחה" : "השהה מנוחה"}
            onClick={() => onChange((paused ? resumeRest : pauseRest)(rest, Date.now()))}
            className={cn(
              TIMER_BUTTON,
              "bg-[color:var(--accent-strength)] text-[color:var(--accent-contrast)]",
            )}
          >
            {paused ? <PlayIcon className="h-5 w-5" /> : <PauseIcon className="h-5 w-5" />}
          </GuardedButton>
          <GuardedButton
            aria-label="הוסף 15 שניות"
            disabled={remaining >= MAX_REST_SECONDS * 1000}
            onClick={() => onChange(adjustRest(rest, REST_STEP_SECONDS, Date.now()))}
            className={cn(TIMER_BUTTON, QUIET)}
          >
            <span dir="ltr">+{REST_STEP_SECONDS}</span>
          </GuardedButton>
          <GuardedButton
            aria-label="דלג על מנוחה"
            onClick={onSkip}
            className={cn(TIMER_BUTTON, QUIET)}
          >
            <SkipIcon className="h-5 w-5" />
          </GuardedButton>
        </div>
      )}
      <div
        data-rest-progress
        aria-hidden="true"
        className="h-1 bg-border"
      >
        <div
          className={cn(
            "h-full rounded-e-full transition-[width] duration-300 ease-linear",
            done
              ? "bg-emerald-500"
              : paused
                ? "bg-[color:var(--muted)]"
                : "bg-[color:var(--accent-strength)]",
          )}
          style={{ width: `${done ? 100 : (remaining / (rest.seconds * 1000)) * 100}%` }}
        />
      </div>
    </section>
  );
}

/**
 * Finish button and rest controls, always in reach; the countdown joins them only
 * during a rest. Sticky rather than fixed: it
 * takes its own space at the end of the page, so it never covers the last
 * exercise, and it stops above the bottom navigation. The bottom margin offsets
 * the page's own padding (AppShell `pb-32`) so it rests exactly where it sticks.
 */
export function WorkoutDock({
  rest,
  onRestChange,
  onSkipRest,
  onFinish,
}: {
  rest: RestTimer | null;
  onRestChange: (rest: RestTimer | null) => void;
  onSkipRest: () => void;
  onFinish: () => void;
}) {
  const settings = useSettings();
  const seconds = clampRestSeconds(settings.restTimer?.seconds);
  const sound = settings.restTimer?.sound !== false;
  const vibrate = settings.restTimer?.vibrate !== false;
  // The dock is on screen exactly while a workout with exercises is open.
  const wakeSupported = canWakeLock();
  const keepAwake = wakeSupported && settings.keepScreenAwake === true;
  const wakeRefused = useWakeLock(keepAwake);
  const [configuring, setConfiguring] = useState(false);
  // The end time of a rest that is over but still showing its message.
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const resting = rest !== null && !("endsAt" in rest && rest.endsAt === endedAt);
  // A rest replaces the settings panel, which must not pop back when it ends.
  if (rest && configuring) setConfiguring(false);

  const save = (patch: Partial<NonNullable<Settings["restTimer"]>>) =>
    updateSettings({
      ...settings,
      restTimer: { seconds, sound, vibrate, ...patch },
    });

  return (
    <div
      data-workout-dock={rest ? "resting" : configuring ? "expanded" : "compact"}
      className="sticky bottom-[calc(var(--bottom-nav-height)+8px)] z-20 mb-[calc(var(--bottom-nav-height)+8px-8rem)] rounded-2xl border border-border bg-surface-raised p-2 shadow-float"
    >
      {configuring && !rest && (
        <div className="mb-2 space-y-1 border-b border-border px-1 pb-2">
          <div className="flex items-center justify-between">
            <span className="text-[13.5px] font-semibold text-foreground">זמן מנוחה</span>
            <div className="flex items-center">
              <button
                type="button"
                aria-label="הפחת 15 שניות"
                disabled={seconds <= MIN_REST_SECONDS}
                onClick={() => save({ seconds: clampRestSeconds(seconds - REST_STEP_SECONDS) })}
                className="tap h-11 w-11 rounded-xl text-[20px] font-bold text-foreground disabled:opacity-40"
              >
                −
              </button>
              <output className="w-12 text-center text-[15px] font-bold tabular-nums text-foreground">
                {formatClock(seconds)}
              </output>
              <button
                type="button"
                aria-label="הוסף 15 שניות"
                disabled={seconds >= MAX_REST_SECONDS}
                onClick={() => save({ seconds: clampRestSeconds(seconds + REST_STEP_SECONDS) })}
                className="tap h-11 w-11 rounded-xl text-[20px] font-bold text-foreground disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
          <div className="flex">
            <Toggle
              label="צליל בסיום"
              checked={sound}
              onChange={(value) => save({ sound: value })}
            />
            {canVibrate() && (
              <Toggle
                label="רטט בסיום"
                checked={vibrate}
                onChange={(value) => save({ vibrate: value })}
              />
            )}
          </div>
          <Toggle
            label="השארת המסך דלוק באימון"
            checked={keepAwake}
            disabled={!wakeSupported}
            onChange={(value) => updateSettings({ ...settings, keepScreenAwake: value })}
          />
          {(!wakeSupported || wakeRefused) && (
            <p role="status" className="text-[12px] leading-snug text-muted">
              {wakeSupported
                ? "המכשיר לא אפשר זאת כרגע, למשל בגלל מצב חיסכון בסוללה."
                : "לא נתמך בדפדפן הזה. אפשר להאריך את זמן כיבוי המסך בהגדרות המכשיר."}
            </p>
          )}
        </div>
      )}

      {rest && (
        <RestBar
          rest={rest}
          sound={sound}
          vibrate={vibrate}
          onChange={onRestChange}
          onSkip={onSkipRest}
          onEnd={setEndedAt}
        />
      )}

      <div className="flex items-center gap-1">
        {!resting && (
          <GuardedButton
            aria-label="הגדרות אימון"
            aria-expanded={configuring}
            onClick={() => {
              if (rest) onRestChange(null);
              setConfiguring((v) => !v);
            }}
            className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:text-foreground"
          >
            <SettingsIcon className="h-[18px] w-[18px]" />
          </GuardedButton>
        )}
        <button
          type="button"
          onClick={onFinish}
          aria-label="סיים ושמור אימון"
          className={cn(
            "tap h-11 flex-1 rounded-xl px-4 text-[14px] font-bold",
            // During a rest the countdown leads.
            resting
              ? "bg-surface-2 text-foreground"
              : "bg-[color:var(--accent-strength)] text-[color:var(--accent-contrast)]",
          )}
        >
          סיים ושמור
        </button>
      </div>
    </div>
  );
}
