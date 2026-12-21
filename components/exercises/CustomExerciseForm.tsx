"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Equipment, Exercise, MuscleGroup } from "@/lib/fitness-types";
import { MAX_EXERCISE_NAME, MAX_EXERCISE_NOTE } from "@/lib/exercise-library";
import { readExercisePhoto } from "@/lib/exercise-photo";
import { saveCustomExercise, saveExerciseNote, useExerciseNotes } from "@/lib/fitness-store";
import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from "@/lib/seed-exercises";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { cn, createId } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Label, Select, Textarea } from "@/components/ui/Field";
import { CameraIcon, ChevronIcon } from "@/components/ui/icons";
import { ExerciseImage } from "./ExerciseImage";

const MUSCLES = Object.entries(MUSCLE_GROUP_LABELS) as Array<[MuscleGroup, string]>;

/** Create or edit a personal exercise. An overlay, so a workout behind it stays intact. */
export function CustomExerciseForm({
  exercise,
  onClose,
  onSaved,
}: {
  /** The personal exercise to edit, or null for a new one. */
  exercise: Exercise | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const notes = useExerciseNotes();
  const [initial] = useState(() => ({
    name: exercise?.nameHe ?? "",
    image: exercise?.imagePath,
    muscleGroup: exercise?.muscleGroup ?? ("" as MuscleGroup | ""),
    secondaryMuscles: exercise?.secondaryMuscles ?? [],
    equipment: exercise?.equipment ?? ("" as Equipment | ""),
    note: exercise ? (notes[exercise.id] ?? "") : "",
  }));
  const [form, setForm] = useState(initial);
  const [id] = useState(() => exercise?.id ?? createId("cex"));
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = (change: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...change }));
  const { name, image, muscleGroup, secondaryMuscles, equipment, note } = form;
  const canSave = name.trim() !== "" && muscleGroup !== "" && equipment !== "" && !reading;
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const requestClose = () => (dirty ? setDiscarding(true) : onClose());

  useBodyScrollLock();
  // Capture, so Escape doesn't also close the picker this was opened from.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (discarding) setDiscarding(false);
      else if (dirty) setDiscarding(true);
      else onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [dirty, discarding, onClose]);

  const pickPhoto = async (file: File) => {
    setReading(true);
    setError(null);
    const data = await readExercisePhoto(file);
    setReading(false);
    if (data) patch({ image: data });
    else setError("לא הצלחנו לקרוא את התמונה. נסה תמונה אחרת.");
  };

  const handleSave = () => {
    if (!canSave) return;
    const saved =
      saveCustomExercise({
        id,
        name: name.trim(),
        muscleGroup,
        secondaryMuscles: secondaryMuscles.filter((m) => m !== muscleGroup),
        equipment,
        image,
      }) && saveExerciseNote(id, note.trim());
    if (!saved) {
      setError(
        image
          ? "אין מספיק מקום לשמירה במכשיר. נסה בלי תמונה, או הסר תרגילים אישיים עם תמונות."
          : "השמירה במכשיר נכשלה. אפשר לנסות שוב.",
      );
      return;
    }
    onSaved?.(id);
    onClose();
  };

  const title = exercise ? "עריכת תרגיל אישי" : "תרגיל אישי חדש";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="animate-fade-in fixed inset-x-0 bottom-0 z-[60] flex flex-col bg-background"
      style={{ top: "var(--app-header-height)" }}
    >
      <div className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={requestClose}
            aria-label="חזרה"
            className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground hover:bg-surface-2"
          >
            <ChevronIcon className="h-5 w-5" />
          </button>
          <h2 className="text-[19px] font-extrabold leading-tight text-foreground">{title}</h2>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-md space-y-4 px-4 py-4">
          <div>
            <Label htmlFor="custom-name">שם התרגיל</Label>
            <Input
              id="custom-name"
              autoFocus={!exercise}
              value={name}
              maxLength={MAX_EXERCISE_NAME}
              autoComplete="off"
              onChange={(e) => patch({ name: e.target.value })}
            />
          </div>

          <div className="flex items-center gap-3">
            {image ? (
              <ExerciseImage
                key={image}
                imagePath={image}
                alt="תמונת התרגיל"
                muscleGroup={muscleGroup || "core"}
                imageKey="custom"
                sizes="80px"
                className="h-20 w-20 shrink-0"
              />
            ) : (
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-dashed border-border-strong text-muted">
                <CameraIcon className="h-6 w-6" />
              </span>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={reading}
                onClick={() => fileRef.current?.click()}
              >
                {reading ? "טוען…" : image ? "החלפת תמונה" : "הוספת תמונה"}
              </Button>
              {image && (
                <Button type="button" variant="ghost" onClick={() => patch({ image: undefined })}>
                  הסרת תמונה
                </Button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                aria-label="תמונת התרגיל"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void pickPhoto(file);
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="custom-muscle">שריר ראשי</Label>
              <Select
                id="custom-muscle"
                value={muscleGroup}
                onChange={(e) => patch({ muscleGroup: e.target.value as MuscleGroup })}
              >
                <option value="" disabled>
                  בחירה…
                </option>
                {MUSCLES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="custom-equipment">ציוד</Label>
              <Select
                id="custom-equipment"
                value={equipment}
                onChange={(e) => patch({ equipment: e.target.value as Equipment })}
              >
                <option value="" disabled>
                  בחירה…
                </option>
                {Object.entries(EQUIPMENT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted">
              שרירים משניים (לא חובה)
            </legend>
            <div className="flex flex-wrap gap-2">
              {MUSCLES.filter(([value]) => value !== muscleGroup).map(([value, label]) => {
                const on = secondaryMuscles.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      patch({
                        secondaryMuscles: on
                          ? secondaryMuscles.filter((m) => m !== value)
                          : [...secondaryMuscles, value],
                      })
                    }
                    className={cn(
                      "tap h-11 rounded-full border px-4 text-[13px] font-semibold",
                      on
                        ? "border-[color:var(--accent-strength)] bg-[color:var(--accent-strength-soft)] text-[color:var(--accent-strength)]"
                        : "border-border bg-surface text-muted",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <Label htmlFor="custom-note">הערות (לא חובה)</Label>
            <Textarea
              id="custom-note"
              value={note}
              maxLength={MAX_EXERCISE_NOTE}
              onChange={(e) => patch({ note: e.target.value })}
            />
            <p className="mt-1 text-[12px] text-muted">יוצגו גם בזמן האימון.</p>
          </div>
        </div>
      </div>

      <div
        className="shrink-0 border-t border-border bg-surface"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto max-w-md px-4 py-3">
          {error && (
            <p
              role="alert"
              className="mb-2 text-[13px] font-semibold text-red-600 dark:text-red-400"
            >
              {error}
            </p>
          )}
          <Button size="lg" className="w-full" disabled={!canSave} onClick={handleSave}>
            שמירת תרגיל
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={discarding}
        title="לצאת בלי לשמור?"
        description="הפרטים שמילאת לא יישמרו."
        confirmLabel="צא בלי לשמור"
        cancelLabel="המשך לערוך"
        tone="danger"
        onConfirm={onClose}
        onCancel={() => setDiscarding(false)}
      />
    </div>,
    document.body,
  );
}
