"use client";

import Link from "next/link";
import { retryUnsavedWorkoutDraft, useLeftUnsavedDraft } from "@/lib/active-workout-draft";
import { exportWorkoutDraft } from "@/lib/backup";
import { dismissSaveStatus, retryFailedSaves, useSaveStatus } from "@/lib/save-status";
import { XIcon } from "@/components/ui/icons";

const ACTION = "tap flex h-11 shrink-0 items-center px-2 font-bold text-accent";

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="pointer-events-auto flex min-h-12 w-full max-w-sm items-center gap-2 rounded-2xl border border-border-strong bg-surface-raised py-1 ps-4 text-[13.5px] font-semibold text-foreground shadow-float"
    >
      {children}
    </div>
  );
}

/**
 * Says when a change wasn't stored, with retry, or when unreadable data was set aside.
 * An unfinished workout that exists only in memory stays announced until it is stored.
 */
export function StorageNotice() {
  const { failed, preserved } = useSaveStatus();
  const workout = useLeftUnsavedDraft();
  if (!failed && !preserved && !workout) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[80] flex flex-col items-center gap-2 px-4"
      style={{ bottom: "calc(var(--bottom-nav-height) + 8px)" }}
    >
      {workout && (
        <Notice>
          <span className="min-w-0 flex-1 leading-snug">
            האימון הפתוח לא נשמר במכשיר. סגירת האפליקציה תמחק אותו.
          </span>
          <button type="button" onClick={retryUnsavedWorkoutDraft} className={ACTION}>
            נסה שוב
          </button>
          <button
            type="button"
            onClick={() => exportWorkoutDraft(workout)}
            className={`${ACTION} pe-4`}
          >
            ייצוא
          </button>
        </Notice>
      )}
      {(failed || preserved) && (
        <Notice>
          <span className="min-w-0 flex-1 leading-snug">
            {failed
              ? "השינוי לא נשמר במכשיר"
              : "חלק מהנתונים השמורים לא היו קריאים. עותק שלהם נשמר במכשיר."}
          </span>
          {failed ? (
            <button type="button" onClick={retryFailedSaves} className={ACTION}>
              נסה שוב
            </button>
          ) : (
            <Link href="/backup" onClick={dismissSaveStatus} className={ACTION}>
              להורדה
            </Link>
          )}
          <button
            type="button"
            aria-label="סגירת ההודעה"
            onClick={dismissSaveStatus}
            className="tap flex h-11 w-11 shrink-0 items-center justify-center text-muted"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </Notice>
      )}
    </div>
  );
}
