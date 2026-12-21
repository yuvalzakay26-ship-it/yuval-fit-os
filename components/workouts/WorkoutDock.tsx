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
  clampRestSeconds,
  formatClock,
  pauseRest,
  resetRest,
  restRemaining,
  resumeRest,
  startRest,
} from "@/lib/rest-timer";
import { useGhostTapGuard } from "@/lib/use-ghost-tap-guard";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import {
  CheckIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
  ResetIcon,
  SettingsIcon,
  SkipIcon,
} from "@/components/ui/icons";

function IconButton({
  label,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="tap flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-muted hover:text-foreground"
      {...props}
    >
      {children}
    </button>
  );
}

function StartRestButton({ seconds, onStart }: { seconds: number; onStart: () => void }) {
  const isGhostTap = useGhostTapGuard();
  return (
    <button
      type="button"
      onClick={() => {
        if (!isGhostTap()) onStart();
      }}
      className="tap flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-[14px] font-bold tabular-nums text-foreground"
    >
      <ClockIcon className="h-5 w-5 text-[color:var(--accent-strength)]" />
      מנוחה {formatClock(seconds)}
    </button>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 flex-1 items-center justify-between gap-3 text-[13.5px] font-semibold text-foreground">
      {label}
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="me-3 h-5 w-5 accent-[color:var(--accent-strength)]"
      />
    </label>
  );
}

function ActiveRest({
  rest,
  sound,
  vibrate,
  onChange,
}: {
  rest: RestTimer;
  sound: boolean;
  vibrate: boolean;
  onChange: (rest: RestTimer | null) => void;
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
    if (done && "endsAt" in rest) alertRestEnd(rest.endsAt, { sound, vibrate });
  }, [done, rest, sound, vibrate]);

  return (
    <>
      <span
        role="timer"
        aria-label="זמן מנוחה"
        className={cn(
          "min-w-14 text-center text-[20px] font-extrabold tabular-nums",
          done
            ? "text-emerald-600 dark:text-emerald-400"
            : paused
              ? "text-muted"
              : "text-[color:var(--accent-strength)]",
        )}
      >
        {formatClock(Math.ceil(remaining / 1000))}
      </span>
      <span className="sr-only" role="status">
        {done ? "המנוחה הסתיימה" : ""}
      </span>
      {!done && (
        <IconButton
          label={paused ? "המשך מנוחה" : "השהה מנוחה"}
          onClick={() =>
            onChange((paused ? resumeRest : pauseRest)(rest, Date.now()))
          }
        >
          {paused ? <PlayIcon className="h-5 w-5" /> : <PauseIcon className="h-5 w-5" />}
        </IconButton>
      )}
      <IconButton
        label="אפס מנוחה"
        onClick={() => onChange(resetRest(rest, Date.now()))}
      >
        <ResetIcon className="h-5 w-5" />
      </IconButton>
      <IconButton
        label={done ? "סגור מנוחה" : "דלג על מנוחה"}
        onClick={() => onChange(null)}
      >
        {done ? <CheckIcon className="h-5 w-5" /> : <SkipIcon className="h-5 w-5" />}
      </IconButton>
    </>
  );
}

/**
 * Rest timer and finish button, always in reach. Sticky rather than fixed: it
 * takes its own space at the end of the page, so it never covers the last
 * exercise, and it stops above the bottom navigation. The bottom margin offsets
 * the page's own padding (AppShell `pb-32`) so it rests exactly where it sticks.
 */
export function WorkoutDock({
  rest,
  onRestChange,
  onFinish,
}: {
  rest: RestTimer | null;
  onRestChange: (rest: RestTimer | null) => void;
  onFinish: () => void;
}) {
  const settings = useSettings();
  const seconds = clampRestSeconds(settings.restTimer?.seconds);
  const autoStart = settings.restTimer?.autoStart === true;
  const sound = settings.restTimer?.sound !== false;
  const vibrate = settings.restTimer?.vibrate !== false;
  const [configuring, setConfiguring] = useState(false);

  const save = (patch: Partial<NonNullable<Settings["restTimer"]>>) =>
    updateSettings({
      ...settings,
      restTimer: { ...settings.restTimer, seconds, autoStart, ...patch },
    });

  return (
    <div
      data-workout-dock={configuring && !rest ? "expanded" : "compact"}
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
          <Toggle
            label="התחל אוטומטית אחרי כל סט"
            checked={autoStart}
            onChange={(value) => save({ autoStart: value })}
          />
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
        </div>
      )}

      <div className="flex items-center">
        {rest ? (
          <ActiveRest
            rest={rest}
            sound={sound}
            vibrate={vibrate}
            onChange={onRestChange}
          />
        ) : (
          <>
            <StartRestButton
              seconds={seconds}
              onStart={() => {
                setConfiguring(false);
                if (sound) unlockRestSound();
                onRestChange(startRest(seconds, Date.now()));
              }}
            />
            <IconButton
              label="הגדרות מנוחה"
              aria-expanded={configuring}
              onClick={() => setConfiguring((v) => !v)}
            >
              <SettingsIcon className="h-[18px] w-[18px]" />
            </IconButton>
          </>
        )}
        <button
          type="button"
          onClick={onFinish}
          aria-label="סיים ושמור אימון"
          className="tap ms-auto h-11 shrink-0 rounded-xl bg-[color:var(--accent-strength)] px-4 text-[14px] font-bold text-[color:var(--accent-contrast)]"
        >
          סיים ושמור
        </button>
      </div>
    </div>
  );
}
