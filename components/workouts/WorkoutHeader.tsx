"use client";

import { formatClock } from "@/lib/rest-timer";
import { useNow } from "@/lib/use-now";
import { Card } from "@/components/ui/Card";
import { CheckIcon, PencilIcon } from "@/components/ui/icons";

export type SaveStatus = "none" | "saved" | "waiting" | "failed";

const STATUS_TEXT: Record<Exclude<SaveStatus, "none">, string> = {
  saved: "נשמר",
  // An older unsaved workout must be resolved before this one may replace it.
  waiting: "ממתין לבחירה",
  failed: "לא נשמר",
};

function Elapsed({ since }: { since: number }) {
  const now = useNow(1000);
  return (
    // Named in words: the rest countdown is on the same screen.
    <span className="flex items-center gap-1">
      <span aria-hidden="true" className="font-medium">
        זמן אימון
      </span>
      <span role="timer" aria-label="זמן אימון">
        {formatClock((now - since) / 1000)}
      </span>
    </span>
  );
}

/** Name (editable in place), elapsed time, set progress and autosave status. */
export function WorkoutHeader({
  title,
  onTitleChange,
  startedAt,
  completedSets,
  totalSets,
  saveStatus,
  onExit,
}: {
  title: string;
  onTitleChange: (title: string) => void;
  startedAt: number;
  completedSets: number;
  totalSets: number;
  saveStatus: SaveStatus;
  onExit: () => void;
}) {
  return (
    <section aria-label="אימון פעיל">
      <Card className="px-3.5! py-2.5!">
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-1.5">
            <input
              id="workout-title"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="שם האימון"
              aria-label="שם האימון"
              autoComplete="off"
              className="h-11 min-w-0 flex-1 rounded-lg bg-transparent text-[18px] font-extrabold text-foreground outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
            />
            <PencilIcon className="h-4 w-4 shrink-0 text-faint" />
          </label>
          <button
            type="button"
            onClick={onExit}
            className="tap h-11 shrink-0 rounded-xl px-3 text-[13px] font-semibold text-muted hover:text-foreground"
          >
            יציאה
          </button>
        </div>
        <div className="flex items-center gap-3 whitespace-nowrap text-[13px] font-semibold tabular-nums text-muted">
          <Elapsed since={startedAt} />
          {totalSets > 0 && (
            <span>
              {completedSets}/{totalSets} סטים
            </span>
          )}
          {saveStatus !== "none" && (
            <span
              role="status"
              className={
                saveStatus === "failed"
                  ? "ms-auto text-red-600 dark:text-red-400"
                  : "ms-auto flex items-center gap-1 font-medium"
              }
            >
              {saveStatus === "saved" && <CheckIcon className="h-3.5 w-3.5" />}
              {STATUS_TEXT[saveStatus]}
            </span>
          )}
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full bg-[color:var(--accent-strength)] transition-[width] duration-500"
            style={{ width: `${totalSets ? (completedSets / totalSets) * 100 : 0}%` }}
          />
        </div>
      </Card>
    </section>
  );
}
