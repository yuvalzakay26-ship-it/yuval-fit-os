"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type {
  MuscleGroup,
  SetEntry,
  WorkoutExerciseEntry,
  WorkoutSession,
} from "@/lib/fitness-types";
import {
  MUSCLE_GROUP_LABELS,
  getExerciseById,
  muscleGroupsForExercises,
} from "@/lib/seed-exercises";
import { addWorkout, useWorkouts } from "@/lib/fitness-store";
import { lastPerformance } from "@/lib/analytics";
import { cn, createId, formatSetsSummary, todayISO } from "@/lib/utils";
import { identityLabel, workoutIdentity } from "@/lib/workout-theme";
import {
  type ActiveWorkoutDraft,
  clearActiveWorkoutDraft,
  fromActiveWorkoutDraft,
  getActiveWorkoutDraft,
  hasMeaningfulWorkoutDraft,
  saveActiveWorkoutDraft,
  toActiveWorkoutDraft,
  useIsClient,
} from "@/lib/active-workout-draft";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Label } from "@/components/ui/Field";
import {
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  GripIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { MuscleChips } from "./MuscleChips";
import { ExercisePicker } from "./ExercisePicker";
import { DraftRestoreCard } from "./DraftRestoreCard";

function emptySet(setNumber: number): SetEntry {
  return { setNumber, weightKg: 0, reps: 0, completed: false };
}

/**
 * Move one exercise entry from `fromIndex` to `toIndex`, returning a new array.
 *
 * The active-workout order is stored purely as the order of the `entries`
 * array, so reordering is just relocating an entry inside it. The *entire*
 * entry object is preserved — its sets, kg/reps, completed flags, exercise id,
 * everything — so no set data is ever lost or reset when reordering. Out-of-range
 * indices and no-op moves return the original array unchanged.
 */
export function moveWorkoutEntry<T>(
  entries: T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= entries.length ||
    toIndex >= entries.length
  ) {
    return entries;
  }
  const next = entries.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/** Prefill data for the builder (from a template or a duplicated workout). */
export interface BuilderSeed {
  title: string;
  entries: WorkoutExerciseEntry[];
  templateId?: string;
}

export function WorkoutBuilder({
  initial,
  resumed = false,
  sourceLabel = null,
  onSaved,
  onCancel,
}: {
  initial?: BuilderSeed | null;
  /**
   * True when this builder was opened by *restoring* the auto-saved draft (the
   * seed already IS the draft). In that case there is no conflict to resolve and
   * auto-save resumes immediately, re-writing the same draft slot.
   */
  resumed?: boolean;
  /**
   * Display-only origin hint — the template name when this session was started
   * from a saved/recommended template. Shown in the hero as "מתאמן לפי: …" so the
   * user knows what they are training by. Pure presentation: it carries no schema
   * field, is never persisted into the draft or history, and does not affect the
   * editable title (which the user may freely rename).
   */
  sourceLabel?: string | null;
  onSaved: (session: WorkoutSession) => void;
  onCancel: () => void;
}) {
  const workouts = useWorkouts();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [entries, setEntries] = useState<WorkoutExerciseEntry[]>(
    initial?.entries ?? [],
  );
  // Follows whichever session is loaded, so restoring a found draft also restores
  // its own template link.
  const [templateId, setTemplateId] = useState(initial?.templateId);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Reorder mode is a deliberate, explicit state (not always-on dragging) so
  // normal scrolling and set-input interactions never fight a drag gesture on
  // mobile. Entered via the "סדר תרגילים" pill, exited via "סיום סידור".
  const [reordering, setReordering] = useState(false);

  /* ----------------------- Collapsible cards (Phase 3.xx) ----------------------
     Each exercise card can be minimised to a compact summary so a long session
     (4–6 exercises) stops being an endless scroll. This is **visual only**:
     collapse state lives entirely in this Set of exercise ids — it never enters
     `entries`, the draft, or saved history, and never touches a single
     kg/reps/completed value. New exercises start expanded (absent from the Set);
     the user's manual choice is respected for the rest of the session and nothing
     auto-collapses. The no-duplicate rule guarantees `exerciseId` is unique within
     the active workout, so it is a safe key. */
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(
    () => new Set(),
  );

  const toggleExerciseCollapsed = (exerciseId: string) =>
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(exerciseId)) next.delete(exerciseId);
      else next.add(exerciseId);
      return next;
    });

  const collapseAllExercises = () =>
    setCollapsedIds(new Set(entries.map((e) => e.exerciseId)));

  const expandAllExercises = () => setCollapsedIds(new Set());

  /* ----------------------- Auto-save draft (Phase 3.xx) -----------------------
     Protects the in-progress session against accidental loss before the final
     `סיים ושמור אימון`. The draft is a single local slot, separate from workout
     history. See `lib/active-workout-draft.ts` + docs.

     - `pendingDraft`  : the draft that already existed when this builder opened,
                         captured once post-hydration. When NOT resuming and it is
                         meaningful, it surfaces as a restore/conflict card and
                         auto-save is HELD until resolved, so the found draft is
                         never silently overwritten by a new/template session.
     - `latestDraftRef`: the last meaningful draft, flushed on unmount/pagehide so
                         a fast navigation can't drop the final keystroke. */
  const mounted = useIsClient();
  const [captured, setCaptured] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<ActiveWorkoutDraft | null>(
    null,
  );
  // One-time, post-hydration capture via the sanctioned "adjust state during
  // render" pattern (gated on `mounted`, so it never runs during SSR/hydration →
  // no mismatch, and converges as `captured` flips true). Resuming means the seed
  // already IS the draft, so there is nothing to reconcile.
  if (mounted && !captured) {
    setCaptured(true);
    if (!resumed) {
      const open = getActiveWorkoutDraft();
      if (hasMeaningfulWorkoutDraft(open)) setPendingDraft(open);
    }
  }

  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const latestDraftRef = useRef<ActiveWorkoutDraft | null>(null);

  const usedIds = useMemo(() => new Set(entries.map((e) => e.exerciseId)), [entries]);

  // Recently-performed exercises, derived purely from history (newest-first),
  // de-duplicated. Surfaced as a quick "recently used" rail in the picker — no
  // new data model, nothing inferred.
  const recentIds = useMemo(() => {
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const session of workouts) {
      for (const entry of session.exercises) {
        if (seen.has(entry.exerciseId)) continue;
        if (!getExerciseById(entry.exerciseId)) continue;
        seen.add(entry.exerciseId);
        ids.push(entry.exerciseId);
      }
    }
    return ids;
  }, [workouts]);

  const addExercise = (exerciseId: string) => {
    // Guard against duplicates so re-tapping in the picker can't add an
    // exercise twice — matches the builder's long-standing one-of-each rule.
    if (!exerciseId || usedIds.has(exerciseId)) return;
    setEntries((prev) => [...prev, { exerciseId, sets: [emptySet(1)] }]);
  };

  const removeExercise = (exerciseId: string) => {
    setEntries((prev) => prev.filter((e) => e.exerciseId !== exerciseId));
    // Drop any lingering collapse flag so re-adding the same exercise later
    // starts expanded (collapse is UI-only, keyed purely by exerciseId).
    setCollapsedIds((prev) => {
      if (!prev.has(exerciseId)) return prev;
      const next = new Set(prev);
      next.delete(exerciseId);
      return next;
    });
  };

  // Reorder by array position. The whole entry object travels with the move, so
  // its sets / kg / reps / completed values stay attached to the right exercise.
  const moveEntry = (fromIndex: number, toIndex: number) =>
    setEntries((prev) => moveWorkoutEntry(prev, fromIndex, toIndex));

  const addSet = (exerciseId: string) =>
    setEntries((prev) =>
      prev.map((e) =>
        e.exerciseId === exerciseId
          ? { ...e, sets: [...e.sets, emptySet(e.sets.length + 1)] }
          : e,
      ),
    );

  const removeSet = (exerciseId: string, setNumber: number) =>
    setEntries((prev) =>
      prev.map((e) =>
        e.exerciseId === exerciseId
          ? {
              ...e,
              sets: e.sets
                .filter((s) => s.setNumber !== setNumber)
                .map((s, i) => ({ ...s, setNumber: i + 1 })),
            }
          : e,
      ),
    );

  const updateSet = (
    exerciseId: string,
    setNumber: number,
    patch: Partial<SetEntry>,
  ) =>
    setEntries((prev) =>
      prev.map((e) =>
        e.exerciseId === exerciseId
          ? {
              ...e,
              sets: e.sets.map((s) =>
                s.setNumber === setNumber ? { ...s, ...patch } : s,
              ),
            }
          : e,
      ),
    );

  const muscleGroups = useMemo<MuscleGroup[]>(
    () => muscleGroupsForExercises(entries.map((e) => e.exerciseId)),
    [entries],
  );

  // The whole session takes on one dominant muscle identity, so its hero,
  // progress bar and finish CTA all paint in the same hue instead of the old
  // uniform strength blue. Presentation only — derived, never stored.
  const identity = useMemo(() => workoutIdentity(muscleGroups), [muscleGroups]);
  const eyebrow = identityLabel(identity, MUSCLE_GROUP_LABELS);

  const totalSets = entries.reduce((n, e) => n + e.sets.length, 0);
  const completedSets = entries.reduce(
    (n, e) => n + e.sets.filter((s) => s.completed).length,
    0,
  );
  const progressPct = totalSets ? Math.round((completedSets / totalSets) * 100) : 0;
  const canSave = entries.length > 0;

  // Drives the single "collapse all / expand all" toggle: when every card is
  // already minimised the control flips to "expand all". Stale ids (for removed
  // exercises) can't make this true because they are pruned on remove.
  const allCollapsed =
    entries.length > 0 &&
    entries.every((e) => collapsedIds.has(e.exerciseId));

  // The "current" exercise is the first one still carrying an unfinished set —
  // it gets the live highlight + "עכשיו" badge. Once everything's ticked there
  // is no current exercise, so no misleading badge appears.
  const currentExerciseId = entries.find(
    (e) => e.sets.length === 0 || e.sets.some((s) => !s.completed),
  )?.exerciseId;

  // Auto-save the in-progress session whenever it changes. Held until we are on
  // the client and until any found-draft conflict is resolved. All state/storage
  // writes happen inside the debounce timer (never synchronously in the effect
  // body). A non-meaningful session (blank/empty) writes nothing and clears any
  // stale draft, so an untouched builder never leaves an annoying restore prompt.
  useEffect(() => {
    if (!mounted || !captured || pendingDraft) return;
    const id = setTimeout(() => {
      const draft = toActiveWorkoutDraft({ title, entries, templateId });
      if (!hasMeaningfulWorkoutDraft(draft)) {
        latestDraftRef.current = null;
        clearActiveWorkoutDraft();
        setSavedAt(null);
        return;
      }
      latestDraftRef.current = draft;
      saveActiveWorkoutDraft(draft);
      setSavedAt(draft.updatedAt);
    }, 400);
    return () => clearTimeout(id);
  }, [title, entries, templateId, mounted, captured, pendingDraft]);

  // Flush the latest draft on unmount / page hide so a fast tab-switch or route
  // change can't lose the final edit caught inside the debounce window. The ref
  // is nulled on final save / discard, so those intentional clears are never
  // resurrected by this flush.
  useEffect(() => {
    const flush = () => {
      if (latestDraftRef.current) saveActiveWorkoutDraft(latestDraftRef.current);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // Restore the found draft into the builder, then resume auto-save (it re-writes
  // the same slot). Replaces whatever blank/template content was loaded.
  const continuePendingDraft = () => {
    if (!pendingDraft) return;
    const restored = fromActiveWorkoutDraft(pendingDraft);
    setTitle(restored.title);
    setEntries(restored.entries);
    setTemplateId(restored.templateId);
    setPendingDraft(null);
  };

  // Discard the found draft and keep the current (blank/template) session, which
  // then auto-saves fresh. Explicit, user-initiated — never silent.
  const discardPendingDraft = () => {
    clearActiveWorkoutDraft();
    latestDraftRef.current = null;
    setPendingDraft(null);
  };

  const handleSave = () => {
    if (!canSave) return;
    const session: WorkoutSession = {
      id: createId("wk"),
      date: todayISO(),
      title: title.trim() || "אימון",
      muscleGroups,
      exercises: entries,
      ...(templateId ? { templateId } : {}),
    };
    addWorkout(session);
    // The session is now officially in history → its in-progress draft is done.
    // Guard on `pendingDraft`: if an unrelated found-draft is still awaiting the
    // user's choice, leave it intact (it belongs to a different session).
    if (!pendingDraft) {
      latestDraftRef.current = null;
      clearActiveWorkoutDraft();
    }
    onSaved(session);
  };

  const meaningfulNow = entries.length > 0 || title.trim().length > 0;

  // Cancelling never destroys data by default: the draft is auto-saved and stays
  // recoverable from the hub. We only confirm when there is something to keep,
  // and only an explicit "discard" choice clears the draft.
  const handleCancel = () => {
    if (pendingDraft) {
      // The current session was never drafted (auto-save was held); the found
      // draft stays safe for later. Just leave.
      onCancel();
      return;
    }
    if (meaningfulNow) {
      setCancelConfirm(true);
      return;
    }
    onCancel();
  };

  const leaveKeepingDraft = () => {
    setCancelConfirm(false);
    onCancel();
  };

  const leaveDiscardingDraft = () => {
    clearActiveWorkoutDraft();
    latestDraftRef.current = null;
    setCancelConfirm(false);
    onCancel();
  };

  const savedTime = savedAt
    ? (() => {
        try {
          return new Intl.DateTimeFormat("he-IL", {
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date(savedAt));
        } catch {
          return "";
        }
      })()
    : "";

  return (
    <div className="space-y-4">
      {/* ===== Unsaved-draft conflict =====
          Shown when a NEW or template session opens while a meaningful draft
          already exists. Auto-save is held until the user resolves this, so the
          found draft is never silently overwritten. */}
      {pendingDraft && (
        <DraftRestoreCard
          draft={pendingDraft}
          onContinue={continuePendingDraft}
          onDiscard={discardPendingDraft}
          description="כבר יש אצלך אימון שלא נשמר. אפשר להמשיך אותו, או למחוק את הטיוטה ולהתחיל מחדש."
          discardLabel="מחק טיוטה"
        />
      )}

      {/* ===== Active session hero ===== */}
      <Card
        variant="raised"
        style={identity.style}
        className="module-mg-duo sheen relative overflow-hidden p-5"
      >
        {/* Twin corner glows in the session's identity hue. */}
        <div
          className="pointer-events-none absolute -end-12 -top-14 h-40 w-40 rounded-full opacity-60 blur-2xl"
          style={{ background: "var(--mg-soft)" }}
        />
        <div
          className="pointer-events-none absolute -start-12 -bottom-12 h-36 w-36 rounded-full opacity-45 blur-2xl"
          style={{ background: "var(--mg-2-soft)" }}
        />

        <div className="relative space-y-4">
          {/* Eyebrow: a live pulse dot says "you're now training", with an
              optional "מתאמן לפי: …" origin line when started from a template. */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
                  style={{ background: "var(--mg)" }}
                />
                <span
                  className="relative inline-flex h-2.5 w-2.5 rounded-full"
                  style={{ background: "var(--mg)" }}
                />
              </span>
              <span
                className="text-[11px] font-bold uppercase tracking-[0.08em]"
                style={{ color: "var(--mg)" }}
              >
                אימון פעיל
              </span>
              {muscleGroups.length > 0 && (
                <span className="truncate text-[11px] font-semibold text-faint">
                  · {eyebrow}
                </span>
              )}
            </div>
            {sourceLabel && (
              <p className="text-[12.5px] leading-snug text-muted">
                מתאמן לפי:{" "}
                <span className="font-bold text-foreground">{sourceLabel}</span>
              </p>
            )}
          </div>

          {/* Editable workout title — the headline of the session — with a calm,
              action-oriented helper so it's clear what to do next. */}
          <div>
            <Label htmlFor="workout-title">כותרת האימון</Label>
            <Input
              id="workout-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="לדוגמה: אימון גב ויד אחורית"
              className="text-[17px] font-bold"
            />
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              {entries.length === 0
                ? "התחל בבחירת תרגיל, ואז הוסף סטים ומשקלים."
                : "הוסף סטים, עדכן משקלים וסיים כשאתה מוכן."}
            </p>
          </div>

          {/* Calm auto-save feedback — appears once the draft has been saved and
              there is no unresolved conflict. Reassures without being noisy. */}
          {savedAt && !pendingDraft && (
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-faint">
              <span
                className="inline-flex"
                style={{ color: "var(--mg)" }}
                aria-hidden="true"
              >
                <CheckCircleIcon className="h-3.5 w-3.5" />
              </span>
              <span>נשמר אוטומטית כטיוטה</span>
              {savedTime && (
                <span className="text-faint/70 tabular-nums">· {savedTime}</span>
              )}
            </p>
          )}

          {muscleGroups.length > 0 && <MuscleChips groups={muscleGroups} />}

          {/* At-a-glance session stats. */}
          <div className="grid grid-cols-3 gap-2.5">
            <SessionStat value={entries.length} label="תרגילים" />
            <SessionStat value={totalSets} label="סטים" />
            <SessionStat
              value={completedSets}
              label="בוצעו"
              accent
            />
          </div>

          {/* Workout progress. */}
          {totalSets > 0 && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-muted">
                  התקדמות האימון
                </span>
                <span
                  className="text-[11px] font-bold tabular-nums"
                  style={{ color: "var(--mg)" }}
                >
                  {progressPct}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="mg-gradient h-full rounded-full transition-[width] duration-500 ease-out"
                  style={{ width: `${Math.max(progressPct, completedSets > 0 ? 6 : 0)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* ===== Reorder control =====
          A small secondary pill above the exercise list, sitting next to the
          exercise count — never competing with the main finish CTA. Only useful
          with 2+ exercises. Toggles a dedicated reorder mode (see below) rather
          than making every card draggable all the time, so normal scrolling and
          set-input taps are never hijacked by a stray drag on mobile. */}
      {entries.length >= 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pt-1">
          <h2 className="text-[13px] font-extrabold text-foreground">
            תרגילי האימון{" "}
            <span className="font-bold tabular-nums text-muted">
              ({entries.length})
            </span>
          </h2>
          {/* The collapse + reorder controls are only useful with 2+ exercises;
              with a single exercise the header stands alone. */}
          {entries.length >= 2 && (
          <div className="flex items-center gap-2">
            {/* Collapse all / expand all — a small secondary control, only
                outside reorder mode (reorder has its own focused compact list).
                Collapse is visual-only, so this never touches workout data. */}
            {!reordering && (
              <button
                type="button"
                onClick={
                  allCollapsed ? expandAllExercises : collapseAllExercises
                }
                className="tap inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface-2 px-3 py-1.5 text-[12.5px] font-bold text-foreground transition-colors hover:bg-surface"
              >
                <ChevronDownIcon
                  className={cn("h-4 w-4", !allCollapsed && "rotate-180")}
                />
                {allCollapsed ? "פתח הכל" : "מזער הכל"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setReordering((v) => !v)}
              aria-pressed={reordering}
              className={cn(
                "tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-bold transition-colors",
                reordering
                  ? "border-transparent bg-foreground text-background shadow-soft"
                  : "border-border-strong bg-surface-2 text-foreground hover:bg-surface",
              )}
            >
              <GripIcon className="h-4 w-4" />
              {reordering ? "סיום סידור" : "סדר תרגילים"}
            </button>
          </div>
          )}
        </div>
      )}

      {/* ===== Exercise list =====
          In reorder mode the full editing cards are swapped for a calm, compact
          drag-only sortable list (grip handle + lightweight pointer/touch drag;
          arrow keys on the handle for accessibility — no visible up/down
          buttons). All data lives in `entries`, so reordering the array never
          touches a single kg/reps/completed value; the cards return in the new
          order with everything intact. */}
      {reordering && entries.length >= 2 ? (
        <ReorderList entries={entries} onMove={moveEntry} />
      ) : (
        entries.map((entry) => {
        const exercise = getExerciseById(entry.exerciseId);
        if (!exercise) return null;
        const previous = lastPerformance(workouts, entry.exerciseId);
        // Each card paints in its own muscle group's colour identity.
        const exIdentity = workoutIdentity([exercise.muscleGroup]);
        const doneSets = entry.sets.filter((s) => s.completed).length;
        const allDone = entry.sets.length > 0 && doneSets === entry.sets.length;
        const isCurrent = entry.exerciseId === currentExerciseId;
        const collapsed = collapsedIds.has(entry.exerciseId);

        return (
          <div
            key={entry.exerciseId}
            style={{
              ...exIdentity.style,
              ...(isCurrent ? { borderColor: "var(--mg)" } : {}),
            }}
            className={cn(
              "module-mg sheen relative overflow-hidden rounded-2xl border border-border bg-surface-2 p-3.5 transition-shadow",
              isCurrent && "shadow-glow-mg",
            )}
          >
            {/* Soft identity glow in the top corner. */}
            <div
              className="pointer-events-none absolute -end-8 -top-10 h-24 w-24 rounded-full opacity-50 blur-2xl"
              style={{ background: "var(--mg-soft)" }}
            />

            <div className="relative">
              {/* Header: image · title · status · collapse toggle · delete.
                  The header is identical whether the card is collapsed or
                  expanded — only the body below it changes. */}
              <div className="flex items-start gap-3">
                <ExerciseImage
                  imagePath={exercise.imagePath}
                  alt={exercise.nameHe}
                  muscleGroup={exercise.muscleGroup}
                  imageKey={exercise.imageKey}
                  sizes="56px"
                  className="h-14 w-14 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[10px] font-bold uppercase tracking-[0.06em]"
                      style={{ color: "var(--mg)" }}
                    >
                      {MUSCLE_GROUP_LABELS[exercise.muscleGroup]}
                    </span>
                    {isCurrent && (
                      <span className="mg-gradient inline-flex items-center rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-[color:var(--accent-contrast)]">
                        עכשיו
                      </span>
                    )}
                    {allDone && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                        <CheckIcon className="h-3 w-3" /> הושלם
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[15px] font-bold leading-tight text-foreground">
                    {exercise.nameHe}
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted">
                    {previous ? (
                      <>
                        פעם קודמת:{" "}
                        <span dir="ltr" className="font-semibold tabular-nums">
                          {formatSetsSummary(previous.sets)}
                        </span>
                      </>
                    ) : (
                      "אין ביצוע קודם עדיין"
                    )}
                  </p>
                </div>
                {/* Right-side controls: collapse/expand chevron (always) and,
                    only when expanded, the delete-exercise button — collapsed
                    cards stay a clean summary. Both are dedicated buttons, so
                    tapping kg/reps/completed never toggles the card. */}
                <div className="-me-1 flex shrink-0 items-center gap-0.5">
                  {!collapsed && (
                    <button
                      onClick={() => removeExercise(entry.exerciseId)}
                      className="tap flex h-8 w-8 items-center justify-center rounded-lg text-faint/70 hover:bg-red-500/10 hover:text-red-500"
                      aria-label="הסרת תרגיל"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleExerciseCollapsed(entry.exerciseId)}
                    aria-expanded={!collapsed}
                    aria-label={
                      collapsed
                        ? `הצג סטים: ${exercise.nameHe}`
                        : `הסתר סטים: ${exercise.nameHe}`
                    }
                    className="tap flex h-8 w-8 items-center justify-center rounded-lg text-faint/80 transition-colors hover:bg-[color:var(--mg-soft)] hover:text-[color:var(--mg)]"
                  >
                    <ChevronDownIcon
                      className={cn(
                        "h-[18px] w-[18px] transition-transform",
                        !collapsed && "rotate-180",
                      )}
                    />
                  </button>
                </div>
              </div>

              {collapsed ? (
                /* Collapsed: a premium compact summary instead of the sets
                   table. Image / name / muscle / badges / previous performance
                   already live in the shared header above; this adds the
                   set-count and completed-count at a glance. No inputs render,
                   so nothing can be edited until the card is expanded again —
                   but every value stays untouched in `entries`. */
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-[color:var(--mg-soft)] px-3 py-2.5">
                  <span className="text-[12.5px] font-semibold text-muted">
                    <span className="tabular-nums" style={{ color: "var(--mg)" }}>
                      {entry.sets.length}
                    </span>{" "}
                    סטים
                    <span className="mx-1.5 text-faint">·</span>
                    <span className="tabular-nums" style={{ color: "var(--mg)" }}>
                      {doneSets}
                    </span>{" "}
                    מתוך{" "}
                    <span className="tabular-nums">{entry.sets.length}</span> בוצעו
                  </span>
                </div>
              ) : (
                <>
              {/* Sets header. */}
              <div className="mt-3 grid grid-cols-[1.5rem_1fr_1fr_2.25rem_1.5rem] items-center gap-2 px-0.5 text-[10px] font-bold uppercase tracking-wide text-faint">
                <span className="text-center">סט</span>
                <span className="text-center">ק&quot;ג</span>
                <span className="text-center">חזרות</span>
                <span className="text-center">בוצע</span>
                <span />
              </div>

              {/* Set rows. */}
              <div className="mt-1 space-y-1">
                {entry.sets.map((set) => (
                  <div
                    key={set.setNumber}
                    className={cn(
                      "grid grid-cols-[1.5rem_1fr_1fr_2.25rem_1.5rem] items-center gap-2 rounded-xl py-1 transition-colors",
                      set.completed && "bg-[color:var(--mg-soft)]",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 items-center justify-center justify-self-center rounded-lg text-[12px] font-bold tabular-nums transition-colors",
                        set.completed
                          ? "text-[color:var(--mg)]"
                          : "bg-surface text-muted",
                      )}
                    >
                      {set.setNumber}
                    </span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      placeholder="0"
                      aria-label={`משקל (ק"ג), סט ${set.setNumber}`}
                      className="h-10 bg-surface px-2 text-center text-[15px] font-semibold"
                      value={set.weightKg || ""}
                      onChange={(e) =>
                        updateSet(entry.exerciseId, set.setNumber, {
                          weightKg: Number(e.target.value) || 0,
                        })
                      }
                    />
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      aria-label={`חזרות, סט ${set.setNumber}`}
                      className="h-10 bg-surface px-2 text-center text-[15px] font-semibold"
                      value={set.reps || ""}
                      onChange={(e) =>
                        updateSet(entry.exerciseId, set.setNumber, {
                          reps: Number(e.target.value) || 0,
                        })
                      }
                    />
                    <button
                      onClick={() =>
                        updateSet(entry.exerciseId, set.setNumber, {
                          completed: !set.completed,
                        })
                      }
                      aria-label="סימון סט כבוצע"
                      aria-pressed={set.completed}
                      className={cn(
                        "tap flex h-9 w-9 items-center justify-center justify-self-center rounded-xl border transition-all",
                        set.completed
                          ? "mg-gradient shadow-glow-mg border-transparent text-[color:var(--accent-contrast)]"
                          : "border-border bg-surface text-faint",
                      )}
                    >
                      <CheckIcon className="h-[18px] w-[18px]" />
                    </button>
                    <button
                      onClick={() => removeSet(entry.exerciseId, set.setNumber)}
                      className="tap flex h-8 w-full items-center justify-center rounded-lg text-faint/60 hover:text-red-500"
                      aria-label="הסרת סט"
                    >
                      <TrashIcon className="h-[15px] w-[15px]" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                onClick={() => addSet(entry.exerciseId)}
                className="tap mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong/70 py-2 text-[12.5px] font-bold transition-colors hover:bg-[color:var(--mg-soft)]"
                style={{ color: "var(--mg)" }}
              >
                <PlusIcon className="h-4 w-4" /> הוספת סט
              </button>
                </>
              )}
            </div>
          </div>
        );
        })
      )}

      {/* ===== Add exercise — opens the full-screen visual picker. =====
          Hidden while reordering to keep that mode focused and calm; it returns
          the moment the user taps "סיום סידור". */}
      {!reordering && (
      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="tap flex w-full items-center gap-3 rounded-2xl border border-dashed border-border-strong bg-surface-2/60 px-4 py-3.5 text-right hover:border-[color:var(--accent-strength)] hover:bg-surface-2"
      >
        <span className="strength-gradient shadow-glow-strength flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[color:var(--accent-contrast)]">
          <PlusIcon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-bold text-foreground">
            {entries.length === 0 ? "בחר תרגיל ראשון" : "הוסף עוד תרגיל"}
          </span>
          <span className="block text-[12px] text-muted">
            דפדף עם תמונות, חפש או סנן לפי קבוצת שריר
          </span>
        </span>
        <SearchIcon className="h-[18px] w-[18px] shrink-0 text-faint" />
      </button>
      )}

      {/* ===== Finish / save =====
          The identity custom properties (--mg*) only exist where they are
          spread inline, and this block is a sibling of the hero — so it carries
          its own `identity.style`. Without it, the enabled gradient and the
          disabled tint would both resolve against an *undefined* --mg and wash
          out to invisible. Each state is styled explicitly (never relying on the
          base Button's faded `disabled:opacity-50`) so the CTA always reads
          clearly in both themes. */}
      <div style={identity.style} className="space-y-2.5 pt-1">
        {canSave ? (
          <p className="text-center text-[12.5px] font-semibold text-muted">
            <span
              className="tabular-nums"
              style={completedSets > 0 ? { color: "var(--mg)" } : undefined}
            >
              {completedSets}
            </span>{" "}
            מתוך <span className="tabular-nums">{totalSets}</span> סטים בוצעו
          </p>
        ) : (
          <p className="text-center text-[12.5px] font-semibold text-muted">
            הוסף תרגיל אחד כדי להפעיל את שמירת האימון
          </p>
        )}
        <div className="flex gap-2.5">
          {canSave ? (
            <Button
              onClick={handleSave}
              size="lg"
              className="mg-gradient shadow-glow-mg sheen flex-1"
            >
              <CheckIcon className="h-5 w-5" /> סיים ושמור אימון
            </Button>
          ) : (
            // Disabled, but deliberately *visible*: a solid surface fill, a
            // strong border and readable muted text — clearly "temporarily
            // unavailable", never white-on-white. No opacity wash.
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="flex h-12 flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-2xl border border-border-strong bg-surface px-5 text-[15px] font-bold text-muted shadow-soft"
            >
              <CheckIcon className="h-5 w-5 text-faint" /> סיים ושמור אימון
            </button>
          )}
          <Button variant="secondary" size="lg" onClick={handleCancel}>
            ביטול
          </Button>
        </div>
      </div>

      {pickerOpen && (
        <ExercisePicker
          onClose={() => setPickerOpen(false)}
          onAdd={addExercise}
          selectedIds={usedIds}
          recentIds={recentIds}
        />
      )}

      {/* Leaving the builder. The draft is auto-saved, so the default is a safe
          exit that keeps it; an explicit destructive option discards it. */}
      <ConfirmDialog
        open={cancelConfirm}
        title="לצאת מהאימון?"
        description="הטיוטה נשמרה אוטומטית במכשיר הזה — אפשר להמשיך אותה אחר כך מהמסך הראשי. אפשר גם למחוק אותה לגמרי."
        confirmLabel="צא — הטיוטה נשמרה"
        cancelLabel="המשך לערוך"
        onConfirm={leaveKeepingDraft}
        onCancel={() => setCancelConfirm(false)}
        extraAction={{ label: "מחק טיוטה וצא", onClick: leaveDiscardingDraft }}
      />
    </div>
  );
}

/** Live pointer-drag state — only present while a row is being dragged. */
type DragState = {
  /** Current pointer position, in viewport (client) coordinates. */
  x: number;
  y: number;
  /** Where inside the row the finger grabbed (offset from the row's top-left). */
  grabX: number;
  grabY: number;
  /** The dragged row's footprint, so the overlay matches its size. */
  w: number;
  h: number;
};

/**
 * The active-workout reorder mode: a compact, calm, **drag-only** sortable list
 * of the exercises — no visible up/down buttons, no delete, no inputs.
 *
 * Reordering uses a lightweight, dependency-free **Pointer Events** drag (works
 * for mouse *and* touch, unlike native HTML5 DnD which is unreliable on mobile):
 * pressing the grip handle captures the pointer and the list reorders live as
 * the finger/cursor passes other rows. The grip is also a real focusable button
 * so keyboard users can move a row with ArrowUp / ArrowDown — accessible without
 * cluttering the UI with arrow controls.
 *
 * **Drag feel:** the *order* is computed purely from the pointer's Y position
 * (`indexAtY` / row midpoints), but the *visual* dragged item is a floating
 * overlay clone (rendered through a portal, `position: fixed`) that follows the
 * pointer in **both X and Y**. The original row stays in the list as a faded
 * ghost placeholder, so layout never collapses and the order updates underneath
 * by Y midpoint. Because the overlay is positioned absolutely from the live
 * pointer coordinates, it never jumps when the list reorders beneath it — it
 * always sits under the finger. On release the overlay is removed and the real
 * card settles into its new slot.
 *
 * It renders order only; every kg/reps/completed value stays in `entries` and is
 * never touched here — moving a row just relocates its entry in the array via
 * `moveWorkoutEntry`.
 */
function ReorderList({
  entries,
  onMove,
}: {
  entries: WorkoutExerciseEntry[];
  onMove: (fromIndex: number, toIndex: number) => void;
}) {
  // One ref per row, so a pointer Y coordinate can be mapped to a target index.
  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);
  // The row being dragged (drives the ghost placeholder + which entry the
  // floating overlay shows). Mirrored in a ref so the pointer-move handler always
  // reads the latest index after a live reorder.
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeRef = useRef<number | null>(null);
  const setActive = (index: number | null) => {
    activeRef.current = index;
    setActiveIndex(index);
  };
  // Live drag state (drives the floating overlay so it follows X *and* Y). The
  // grab offset + row size are captured once at drag start and carried alongside
  // the pointer position so the overlay sits under the finger at the same
  // relative spot and matches the row's footprint.
  const [drag, setDrag] = useState<DragState | null>(null);

  // The insertion index for a given client-Y: the first row whose vertical
  // midpoint sits below the pointer, else the last row (clamped to the ends).
  const indexAtY = (y: number): number => {
    const rows = rowRefs.current;
    for (let i = 0; i < rows.length; i++) {
      const el = rows[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return rows.length - 1;
  };

  const startDrag = (index: number, e: React.PointerEvent<HTMLButtonElement>) => {
    // Primary button / touch / pen only.
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Capture so every subsequent move/up for this pointer lands on the handle —
    // the key to reliable touch dragging without native HTML5 DnD.
    e.currentTarget.setPointerCapture(e.pointerId);
    // Anchor the overlay to where the finger grabbed within the row + its size.
    const rect = rowRefs.current[index]?.getBoundingClientRect();
    const grabX = rect ? e.clientX - rect.left : 0;
    const grabY = rect ? e.clientY - rect.top : 0;
    setDrag({
      x: e.clientX,
      y: e.clientY,
      grabX,
      grabY,
      w: rect?.width ?? 0,
      h: rect?.height ?? 0,
    });
    setActive(index);
  };

  const onDragMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const from = activeRef.current;
    if (from === null) return;
    e.preventDefault(); // stop the page from scrolling under the drag
    // Move the floating overlay with the pointer (both axes); keep the captured
    // grab offset + size.
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
    // Order is still decided purely by vertical position / row midpoints.
    const to = indexAtY(e.clientY);
    if (to >= 0 && to !== from) {
      onMove(from, to);
      setActive(to);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activeRef.current === null) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
    setActive(null);
    setDrag(null);
  };

  // Keyboard fallback on the handle — accessible reordering with no visible
  // arrow buttons. Home/End jump to the ends.
  const onHandleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    let to = index;
    if (e.key === "ArrowUp") to = index - 1;
    else if (e.key === "ArrowDown") to = index + 1;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = entries.length - 1;
    else return;
    e.preventDefault();
    onMove(index, to);
  };

  // The entry currently floating in the overlay (tracks live across reorders).
  const draggedEntry = activeIndex !== null ? entries[activeIndex] : null;
  const draggedExercise = draggedEntry
    ? getExerciseById(draggedEntry.exerciseId)
    : null;

  return (
    <div className="space-y-2">
      <p className="px-0.5 text-[12px] font-medium text-muted">
        גרור כדי לשנות את סדר התרגילים
      </p>
      <ul className="space-y-2">
        {entries.map((entry, index) => {
          const exercise = getExerciseById(entry.exerciseId);
          if (!exercise) return null;
          const exIdentity = workoutIdentity([exercise.muscleGroup]);
          const dragging = activeIndex === index;

          return (
            <li
              key={entry.exerciseId}
              ref={(el) => {
                rowRefs.current[index] = el;
              }}
              style={exIdentity.style}
              className={cn(
                "module-mg flex select-none items-center gap-2 rounded-2xl border bg-surface-2 p-2.5 transition-[opacity,box-shadow]",
                // While dragging, this row is the ghost/placeholder left behind —
                // its footprint stays so layout never collapses, but it fades and
                // gets a dashed outline; the floating overlay carries the visual.
                dragging
                  ? "border-dashed border-[color:var(--mg)] opacity-40"
                  : "border-border",
              )}
            >
              {/* Grip handle — the *only* reorder control: drag (pointer/touch)
                  or ArrowUp/ArrowDown when focused. `touch-none` stops the page
                  scrolling when a touch drag starts on the handle. */}
              <button
                type="button"
                onPointerDown={(e) => startDrag(index, e)}
                onPointerMove={onDragMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onKeyDown={(e) => onHandleKeyDown(index, e)}
                aria-label={`שינוי מיקום: ${exercise.nameHe}. גרור או השתמש בחיצים למעלה ולמטה`}
                className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-faint transition-colors hover:bg-[color:var(--mg-soft)] hover:text-[color:var(--mg)] active:cursor-grabbing"
              >
                <GripIcon className="h-5 w-5" />
              </button>

              <ReorderRowBody exercise={exercise} entry={entry} />
            </li>
          );
        })}
      </ul>

      {/* Floating overlay clone — follows the pointer in X *and* Y while the row
          above stays as a ghost placeholder. Portaled to <body> with
          `position: fixed` so it is unaffected by any transformed ancestor and
          always sits under the finger, even as the list reorders beneath it.
          Purely decorative (`aria-hidden`, `pointer-events-none`). */}
      {drag &&
        draggedEntry &&
        draggedExercise &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            aria-hidden="true"
            dir="rtl"
            data-testid="reorder-drag-overlay"
            className="pointer-events-none fixed z-50 will-change-transform"
            style={{
              left: drag.x - drag.grabX,
              top: drag.y - drag.grabY,
              width: drag.w,
            }}
          >
            <div
              style={workoutIdentity([draggedExercise.muscleGroup]).style}
              className="module-mg flex scale-[1.03] items-center gap-2 rounded-2xl border border-[color:var(--mg)] bg-surface-2 p-2.5 shadow-glow-mg"
            >
              <span className="flex h-11 w-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--mg)]">
                <GripIcon className="h-5 w-5" />
              </span>
              <ReorderRowBody exercise={draggedExercise} entry={draggedEntry} />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * The shared inner content of a reorder row (image + muscle label + name + a
 * compact sets/done line). Rendered both in the real list rows and inside the
 * floating drag overlay, so the lifted card is pixel-identical to the row it
 * stands in for.
 */
function ReorderRowBody({
  exercise,
  entry,
}: {
  exercise: NonNullable<ReturnType<typeof getExerciseById>>;
  entry: WorkoutExerciseEntry;
}) {
  const doneSets = entry.sets.filter((s) => s.completed).length;
  return (
    <>
      <ExerciseImage
        imagePath={exercise.imagePath}
        alt={exercise.nameHe}
        muscleGroup={exercise.muscleGroup}
        imageKey={exercise.imageKey}
        sizes="44px"
        className="h-11 w-11 shrink-0"
      />

      <div className="min-w-0 flex-1">
        <span
          className="block text-[9.5px] font-bold uppercase tracking-[0.06em]"
          style={{ color: "var(--mg)" }}
        >
          {MUSCLE_GROUP_LABELS[exercise.muscleGroup]}
        </span>
        <p className="truncate text-[14px] font-bold leading-tight text-foreground">
          {exercise.nameHe}
        </p>
        <p className="mt-0.5 text-[11px] text-faint">
          <span className="tabular-nums">{entry.sets.length}</span> סטים
          {doneSets > 0 && (
            <>
              {" · "}
              <span className="tabular-nums">{doneSets}</span> בוצעו
            </>
          )}
        </p>
      </div>
    </>
  );
}

/** A single compact session-summary stat tile in the active-workout hero. */
function SessionStat({
  value,
  label,
  accent = false,
}: {
  value: number;
  label: string;
  accent?: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-surface px-3 py-2.5">
      <span
        aria-hidden="true"
        className="absolute inset-y-0 start-0 w-1 rounded-full"
        style={{ background: "var(--mg)" }}
      />
      <p
        className="text-[20px] font-extrabold leading-none tabular-nums"
        style={accent ? { color: "var(--mg)" } : undefined}
      >
        {value}
      </p>
      <p className="mt-1 text-[11px] font-medium text-faint">{label}</p>
    </div>
  );
}
