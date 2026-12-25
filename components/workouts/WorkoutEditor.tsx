"use client";

import { useState } from "react";
import type { SetEntry, WorkoutExerciseEntry, WorkoutSession } from "@/lib/fitness-types";
import { updateWorkout } from "@/lib/fitness-store";
import { getExerciseById } from "@/lib/seed-exercises";
import { useUnsavedGuard } from "@/lib/use-unsaved-guard";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Label } from "@/components/ui/Field";
import { CheckIcon, ChevronDownIcon, MoreIcon, PlusIcon } from "@/components/ui/icons";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { ExercisePicker } from "./ExercisePicker";
import { SCROLL_CLEAR, SetInput } from "./SetInput";
import { emptySet } from "./WorkoutBuilder";

/** Set, kg, reps, completed. */
const SET_COLUMNS =
  "grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5";

const MIN_DATE = "2000-01-01";

/**
 * Corrects a saved workout. Changes stay here until "save", which updates the
 * original record. Separate from the active workout: no draft, no rest timer.
 * Entries are addressed by position, since old records may repeat an exercise or
 * hold one that has left the library.
 */
export function WorkoutEditor({
  session,
  onSaved,
  onCancel,
}: {
  session: WorkoutSession;
  onSaved: () => void;
  onCancel: () => void;
}) {
  // What editing started from, even if the record changes in another tab.
  const [original] = useState(session);
  const [title, setTitle] = useState(original.title);
  const [date, setDate] = useState(original.date);
  const [entries, setEntries] = useState(original.exercises);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  const today = useToday();
  const dateOk = date === original.date || (date >= MIN_DATE && date <= today);
  const canSave = dateOk && entries.length > 0;
  const dirty =
    title !== original.title ||
    date !== original.date ||
    JSON.stringify(entries) !== JSON.stringify(original.exercises);
  const { blocked, stay, release } = useUnsavedGuard(dirty, onCancel);

  const updateSets = (index: number, change: (sets: SetEntry[]) => SetEntry[]) =>
    setEntries((prev) =>
      prev.map((e, i): WorkoutExerciseEntry =>
        i === index ? { ...e, sets: change(e.sets) } : e,
      ),
    );
  const updateSet = (index: number, setIndex: number, patch: Partial<SetEntry>) =>
    updateSets(index, (sets) =>
      sets.map((s, i) => (i === setIndex ? { ...s, ...patch } : s)),
    );

  const addExercise = (exerciseId: string) =>
    setEntries((prev) =>
      prev.some((e) => e.exerciseId === exerciseId)
        ? prev
        : [...prev, { exerciseId, sets: [emptySet(1)] }],
    );

  const handleSave = () => {
    if (!canSave) return;
    const edit = { title: title.trim() || "אימון", date, exercises: entries };
    if (!dirty || updateWorkout(original.id, edit)) release(onSaved);
    else setFailed(true);
  };

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <h2 className="text-[16px] font-extrabold text-foreground">עריכת אימון</h2>
        <div>
          <Label htmlFor="edit-workout-title">שם האימון</Label>
          <Input
            id="edit-workout-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="אימון"
            autoComplete="off"
          />
        </div>
        <div>
          <Label htmlFor="edit-workout-date">תאריך</Label>
          <Input
            id="edit-workout-date"
            type="date"
            min={MIN_DATE}
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={!dateOk}
            aria-describedby={dateOk ? undefined : "edit-workout-date-error"}
            className="min-w-0 appearance-none dark:[color-scheme:dark]"
          />
          {!dateOk && (
            <p
              id="edit-workout-date-error"
              className="mt-1.5 text-[12.5px] text-red-600 dark:text-red-400"
            >
              בחר תאריך תקין, עד היום.
            </p>
          )}
        </div>
      </Card>

      {entries.map((entry, index) => {
        const exercise = getExerciseById(entry.exerciseId);
        const name = exercise?.nameHe ?? entry.exerciseId;
        return (
          <section
            key={entry.exerciseId + index}
            aria-label={name}
            className="rounded-2xl border border-border bg-surface p-2.5 shadow-soft"
          >
            <div className="flex items-center gap-3 pb-2">
              {exercise && (
                <ExerciseImage
                  imagePath={exercise.imagePath}
                  alt=""
                  muscleGroup={exercise.muscleGroup}
                  imageKey={exercise.imageKey}
                  sizes="44px"
                  className="h-11 w-11 shrink-0"
                />
              )}
              <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-tight text-foreground">
                {name}
              </h3>
              <ActionMenu
                label={`אפשרויות לתרגיל ${name}`}
                actionLabel="הסרת תרגיל"
                onAction={() => setEntries((prev) => prev.filter((_, i) => i !== index))}
                className="tap flex h-11 w-9 items-center justify-center rounded-xl text-muted hover:text-foreground"
              >
                <MoreIcon className="h-5 w-5" />
              </ActionMenu>
            </div>
            <div
              aria-hidden="true"
              className={cn(
                SET_COLUMNS,
                "px-1 pb-1 text-center text-[12px] font-semibold text-muted",
              )}
            >
              <span>סט</span>
              <span>ק&quot;ג</span>
              <span>חזרות</span>
              <span>בוצע</span>
            </div>
            <div className="space-y-1">
              {entry.sets.map((set, setIndex) => {
                const completed = set.completed === true;
                return (
                  <div
                    key={setIndex}
                    className={cn(
                      SET_COLUMNS,
                      "rounded-2xl p-1",
                      completed && "bg-emerald-500/12",
                    )}
                  >
                    <ActionMenu
                      label={`אפשרויות לסט ${set.setNumber}`}
                      actionLabel={`הסרת סט ${set.setNumber}`}
                      onAction={() =>
                        updateSets(index, (sets) =>
                          sets
                            .filter((_, i) => i !== setIndex)
                            .map((s, i) => ({ ...s, setNumber: i + 1 })),
                        )
                      }
                      align="start"
                      className="tap flex h-11 w-full items-center justify-center gap-0.5 rounded-xl text-[15px] font-bold tabular-nums text-foreground"
                    >
                      {set.setNumber}
                      <ChevronDownIcon className="h-3 w-3 opacity-60" />
                    </ActionMenu>
                    <SetInput
                      inputMode="decimal"
                      aria-label={`משקל (ק"ג), סט ${set.setNumber}`}
                      completed={completed}
                      value={set.weightKg}
                      onValueChange={(weightKg) => updateSet(index, setIndex, { weightKg })}
                    />
                    <SetInput
                      inputMode="numeric"
                      aria-label={`חזרות, סט ${set.setNumber}`}
                      completed={completed}
                      value={set.reps}
                      onValueChange={(reps) => updateSet(index, setIndex, { reps })}
                    />
                    <button
                      type="button"
                      onClick={() => updateSet(index, setIndex, { completed: !completed })}
                      aria-label="סימון סט כבוצע"
                      aria-pressed={completed}
                      className={cn(
                        SCROLL_CLEAR,
                        "tap flex h-11 w-11 items-center justify-center rounded-xl border",
                        completed
                          ? "border-transparent bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950"
                          : "border-border-strong bg-surface text-muted",
                      )}
                    >
                      <CheckIcon className="h-5 w-5" />
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() =>
                updateSets(index, (sets) => [
                  ...sets,
                  emptySet(Math.max(0, ...sets.map((s) => s.setNumber)) + 1),
                ])
              }
              className="tap mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-surface-2 text-[14px] font-bold text-foreground"
            >
              <PlusIcon className="h-4 w-4" /> הוספת סט
            </button>
          </section>
        );
      })}

      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="tap flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong text-[14.5px] font-bold text-foreground hover:bg-surface-2"
      >
        <PlusIcon className="h-5 w-5 text-[color:var(--accent-strength)]" /> הוספת תרגיל
      </button>

      {/* Placed like WorkoutDock, whose attribute also lifts the scroll-to-top button. */}
      <div
        data-workout-dock="compact"
        className="sticky bottom-[calc(var(--bottom-nav-height)+8px)] z-20 mb-[calc(var(--bottom-nav-height)+8px-8rem)] rounded-2xl border border-border bg-surface-raised p-2 shadow-float"
      >
        {(failed || entries.length === 0) && (
          <p
            role="alert"
            className="px-1 pb-2 text-[12.5px] font-semibold text-red-600 dark:text-red-400"
          >
            {entries.length === 0
              ? "צריך לפחות תרגיל אחד כדי לשמור."
              : "השמירה נכשלה. השינויים עדיין כאן, אפשר לנסות שוב."}
          </p>
        )}
        <div className="flex gap-2">
          <Button
            className="flex-1 bg-none! bg-[color:var(--accent-strength)]! shadow-none!"
            disabled={!canSave}
            onClick={handleSave}
          >
            שמירת שינויים
          </Button>
          <Button
            variant="secondary"
            onClick={() => (dirty ? setDiscardOpen(true) : release(onCancel))}
          >
            ביטול
          </Button>
        </div>
      </div>

      {pickerOpen && (
        <ExercisePicker
          onClose={() => setPickerOpen(false)}
          onAdd={addExercise}
          selectedIds={new Set(entries.map((e) => e.exerciseId))}
        />
      )}

      <ConfirmDialog
        open={discardOpen}
        title="לבטל את השינויים?"
        description="האימון יישאר כפי שנשמר לפני העריכה."
        confirmLabel="בטל שינויים"
        cancelLabel="המשך לערוך"
        tone="danger"
        onConfirm={() => release(onCancel)}
        onCancel={() => setDiscardOpen(false)}
      />
      <ConfirmDialog
        open={!!blocked}
        title="לצאת בלי לשמור?"
        description="השינויים שעשית באימון לא נשמרו, והם יאבדו אם תצא."
        confirmLabel="צא בלי לשמור"
        cancelLabel="המשך לערוך"
        tone="danger"
        onConfirm={() => {
          stay();
          blocked?.leave();
        }}
        onCancel={stay}
      />
    </div>
  );
}
