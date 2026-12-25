"use client";

import { dismissSaveStatus, retryFailedSaves, useSaveStatus } from "@/lib/save-status";
import { XIcon } from "@/components/ui/icons";

/** Says when a change wasn't stored, with retry, or when unreadable data was set aside. */
export function StorageNotice() {
  const { failed, preserved } = useSaveStatus();
  if (!failed && !preserved) return null;
  return (
    <div
      role="alert"
      className="pointer-events-none fixed inset-x-0 z-[80] flex justify-center px-4"
      style={{ bottom: "calc(var(--bottom-nav-height) + 8px)" }}
    >
      <div className="pointer-events-auto flex min-h-12 w-full max-w-sm items-center gap-2 rounded-2xl border border-border-strong bg-surface-raised py-1 ps-4 text-[13.5px] font-semibold text-foreground shadow-float">
        <span className="min-w-0 flex-1 leading-snug">
          {failed
            ? "השינוי לא נשמר במכשיר"
            : "חלק מהנתונים השמורים לא היו קריאים. עותק שלהם נשמר במכשיר."}
        </span>
        {failed && (
          <button
            type="button"
            onClick={retryFailedSaves}
            className="tap h-11 shrink-0 px-2 font-bold text-accent"
          >
            נסה שוב
          </button>
        )}
        <button
          type="button"
          aria-label="סגירת ההודעה"
          onClick={dismissSaveStatus}
          className="tap flex h-11 w-11 shrink-0 items-center justify-center text-muted"
        >
          <XIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
