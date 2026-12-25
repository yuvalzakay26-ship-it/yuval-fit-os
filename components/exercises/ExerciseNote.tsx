"use client";

import { useState } from "react";
import { MAX_EXERCISE_NOTE } from "@/lib/exercise-library";
import { saveExerciseNote, useExerciseNotes } from "@/lib/fitness-store";
import { cn } from "@/lib/utils";
import { CheckIcon, PencilIcon, PlusIcon } from "@/components/ui/icons";

/**
 * The user's own note for an exercise, edited in place. Every keystroke is saved, so
 * collapsing the card, finishing the workout or closing the app can't lose any of it.
 */
export function ExerciseNote({
  exerciseId,
  name,
  className,
}: {
  exerciseId: string;
  name: string;
  className?: string;
}) {
  const note = useExerciseNotes()[exerciseId] ?? "";
  // The text being edited, or null.
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  if (draft !== null) {
    return (
      <div className={cn("w-full", className)}>
        <textarea
          autoFocus
          value={draft}
          maxLength={MAX_EXERCISE_NOTE}
          rows={2}
          aria-label={`הערה אישית: ${name}`}
          placeholder="למשל: גובה מושב 4, אחיזה צרה"
          onFocus={(e) => e.target.setSelectionRange(draft.length, draft.length)}
          onChange={(e) => {
            setDraft(e.target.value);
            setFailed(!saveExerciseNote(exerciseId, e.target.value));
          }}
          // 16px keeps iOS from zooming in.
          className="block w-full resize-none rounded-xl border border-border-strong bg-surface-2 px-3 py-2 text-[16px] leading-snug text-foreground outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
        />
        <div className="flex items-center justify-between gap-2">
          <p role="status" className="text-[12px] text-muted">
            {failed ? (
              <span className="font-semibold text-red-600 dark:text-red-400">
                ההערה לא נשמרה במכשיר
              </span>
            ) : (
              "נשמר אוטומטית"
            )}
          </p>
          <button
            type="button"
            // Closing would drop a note that isn't stored, so this is also the retry.
            onClick={() => {
              if (failed && !saveExerciseNote(exerciseId, draft)) return;
              setDraft(null);
            }}
            className="tap flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-bold text-foreground"
          >
            <CheckIcon className="h-4 w-4" /> {failed ? "נסה שוב" : "סיום"}
          </button>
        </div>
      </div>
    );
  }

  const edit = () => {
    setFailed(false);
    setDraft(note);
  };

  return note ? (
    <button
      type="button"
      onClick={edit}
      aria-label={`עריכת הערה אישית: ${note}`}
      className={cn(
        "tap flex min-h-11 w-full items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5 text-start text-[13px] leading-snug text-foreground",
        className,
      )}
    >
      <span className="line-clamp-2 min-w-0 flex-1 whitespace-pre-line break-words">
        {note.trim()}
      </span>
      <PencilIcon className="h-4 w-4 shrink-0 text-muted" />
    </button>
  ) : (
    <button
      type="button"
      onClick={edit}
      aria-label={`הוספת הערה אישית: ${name}`}
      className={cn(
        "tap flex h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-[13px] font-semibold text-muted hover:text-foreground",
        className,
      )}
    >
      <PlusIcon className="h-3.5 w-3.5" /> הערה
    </button>
  );
}
