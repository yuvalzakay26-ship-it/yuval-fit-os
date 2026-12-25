"use client";

import Link from "next/link";
import { snoozeBackupReminder, useBackupReminder } from "@/lib/backup-reminder";
import { todayISO } from "@/lib/utils";
import { XIcon } from "@/components/ui/icons";

/** One quiet line at the end of Today, only when a backup is due. */
export function BackupReminderRow() {
  const reminder = useBackupReminder();
  if (!reminder) return null;
  return (
    <div
      data-testid="backup-reminder"
      className="flex items-center gap-1 ps-1 text-[13px] text-muted"
    >
      <span className="min-w-0 flex-1">
        {reminder.lastBackupDays === null
          ? "הנתונים שלך עוד לא גובו."
          : `עברו ${reminder.lastBackupDays} ימים מהגיבוי האחרון.`}
      </span>
      <Link href="/backup" className="tap flex h-11 items-center px-2 font-semibold text-accent">
        לגיבוי
      </Link>
      <button
        type="button"
        aria-label="להזכיר בעוד שבוע"
        onClick={() => snoozeBackupReminder(todayISO())}
        className="tap flex h-11 w-11 items-center justify-center text-faint"
      >
        <XIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
