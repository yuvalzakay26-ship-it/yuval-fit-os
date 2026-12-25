"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { addWorkout, useExerciseLibrary, useSettings, useWorkouts } from "@/lib/fitness-store";
import { lastFilledSets, lastPerformance } from "@/lib/analytics";
import { exportWorkoutDraft } from "@/lib/backup";
import { replaceExercise, suggestAlternatives } from "@/lib/exercise-library";
import { unlockRestSound } from "@/lib/rest-alert";
import { type RestTimer, clampRestSeconds, startRest } from "@/lib/rest-timer";
import { useGhostTapGuard } from "@/lib/use-ghost-tap-guard";
import {
  cn,
  createId,
  formatHebrewDate,
  formatSetsSummary,
  toISODate,
  todayISO,
} from "@/lib/utils";
import { workoutIdentity } from "@/lib/workout-theme";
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
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  CheckIcon,
  ChevronDownIcon,
  ExpandIcon,
  GripIcon,
  MoreIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { ExerciseNote } from "@/components/exercises/ExerciseNote";
import { ExercisePreview } from "@/components/exercises/ExercisePreview";
import { ExercisePicker } from "./ExercisePicker";
import { DraftRestoreCard } from "./DraftRestoreCard";
import { SCROLL_CLEAR, SetInput } from "./SetInput";
import { WorkoutDock } from "./WorkoutDock";
import { type SaveStatus, WorkoutHeader } from "./WorkoutHeader";

/** Set, previous, kg, reps, completed. */
const SET_COLUMNS =
  "grid grid-cols-[2.25rem_4.25rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5";

/** A set tap this soon after "skip" is the second half of a double-tap on it. */
const REST_SKIP_GUARD_MS = 400;

export function emptySet(setNumber: number): SetEntry {
  return { setNumber, weightKg: 0, reps: 0, completed: false };
}

/** Still has work to do: no sets yet, or at least one not marked as done. */
function isUnfinished(entry: WorkoutExerciseEntry): boolean {
  return entry.sets.length === 0 || entry.sets.some((s) => !s.completed);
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
  /** Set when resuming a draft. */
  sessionId?: string;
  startedAt?: number;
  startedAtUnknown?: boolean;
  startedOn?: string;
  rest?: RestTimer | null;
}

export function WorkoutBuilder({
  initial,
  resumed = false,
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
  onSaved: (session: WorkoutSession) => void;
  onCancel: () => void;
}) {
  const workouts = useWorkouts();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [entries, setEntries] = useState<WorkoutExerciseEntry[]>(
    initial?.entries ?? [],
  );
  // The saved workout's id. Fixed for the whole session and kept in its draft, so saving
  // again after a failure can't add the workout twice.
  const [sessionId, setSessionId] = useState(() => initial?.sessionId ?? createId("wk"));
  // Follows whichever session is loaded, so restoring a found draft also restores
  // its own template link.
  const [templateId, setTemplateId] = useState(initial?.templateId);
  const [startedAt, setStartedAt] = useState(() => initial?.startedAt ?? Date.now());
  // A draft from an older version has no start time, so its duration isn't saved.
  const [startedAtUnknown, setStartedAtUnknown] = useState(
    initial?.startedAtUnknown ?? false,
  );
  // The draft's own record of the start date, when it has one.
  const startedOn = useRef(initial?.startedOn);
  const [rest, setRest] = useState<RestTimer | null>(initial?.rest ?? null);
  const restSettings = useSettings().restTimer;
  const isGhostTap = useGhostTapGuard();
  // Skipping closes the rest bar and uncovers the sets behind it.
  const restSkippedAt = useRef(-Infinity);
  const skipRest = () => {
    restSkippedAt.current = performance.now();
    setRest(null);
  };
  const [pickerOpen, setPickerOpen] = useState(false);
  const library = useExerciseLibrary();
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const replacingEntry = entries.find((e) => e.exerciseId === replacingId);
  const replacingExercise = replacingEntry && getExerciseById(replacingEntry.exerciseId);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const closePreview = useCallback(() => setPreviewId(null), []);
  const previewExercise = previewId ? getExerciseById(previewId) : undefined;
  // Reorder mode is a deliberate, explicit state (not always-on dragging) so
  // normal scrolling and set-input interactions never fight a drag gesture on
  // mobile. Entered via the "סדר תרגילים" pill, exited via "סיום סידור".
  const [reordering, setReordering] = useState(false);

  /* ------------------------------ Expansion ------------------------------
     The active exercise is open and the rest are collapsed. A card the user
     opened or closed keeps that choice. UI only: never stored. */
  const [manual, setManual] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  // The exercise the user moved to; falls back to the first unfinished one.
  const [focusId, setFocusId] = useState<string | null>(null);
  const activeId = (
    entries.find((e) => e.exerciseId === focusId && isUnfinished(e)) ??
    entries.find(isUnfinished)
  )?.exerciseId;
  const isOpen = (id: string) => manual.get(id) ?? id === activeId;
  const setAllOpen = (open: boolean) =>
    setManual(new Map(entries.map((e) => [e.exerciseId, open])));

  // Opening one card can collapse another above it. After the change, hold the
  // tapped card where it was (`top`), then make sure the card can be seen.
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const reveal = useRef<{ id: string; top?: number; nextSet?: boolean } | null>(null);
  useLayoutEffect(() => {
    const target = reveal.current;
    if (!target) return;
    reveal.current = null;
    const card = cardRefs.current.get(target.id);
    if (!card) return;
    if (target.top !== undefined) {
      const moved = card.getBoundingClientRect().top - target.top;
      window.scrollBy({ top: moved, behavior: "instant" });
    }
    const nextSet = target.nextSet && card.querySelector('button[aria-pressed="false"]');
    (nextSet || card).scrollIntoView({ block: "nearest" });
  });

  const toggleExercise = (entry: WorkoutExerciseEntry) => {
    const id = entry.exerciseId;
    const open = !isOpen(id);
    setManual((prev) => new Map(prev).set(id, open));
    if (!open) return;
    if (isUnfinished(entry)) setFocusId(id);
    reveal.current = { id, top: cardRefs.current.get(id)?.getBoundingClientRect().top };
  };

  /* ----------------------- Auto-save draft (Phase 3.xx) -----------------------
     Protects the in-progress session against accidental loss before the final
     `סיים ושמור אימון`. The draft is a single local slot, separate from workout
     history. See `lib/active-workout-draft.ts` + docs.

     - `pendingDraft`  : the draft that already existed when this builder opened,
                         captured once post-hydration. When NOT resuming and it is
                         meaningful, it must be resumed or deleted before the new
                         session is shown: there is one draft slot, so nothing
                         entered meanwhile could be kept.
     - `latestDraftRef`: the current draft, written or not yet, flushed when the
                         app is hidden or left so the final edit isn't dropped. */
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

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("none");
  const [finishConfirm, setFinishConfirm] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  // What the device refused to store: the finished workout, or the draft on leaving.
  const [saveError, setSaveError] = useState<"finish" | "leave" | null>(null);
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
    // Re-adding the same exercise later starts from the default.
    setManual((prev) => {
      const next = new Map(prev);
      next.delete(exerciseId);
      return next;
    });
  };

  const replaceWith = (exerciseId: string) => {
    if (!replacingId || usedIds.has(exerciseId)) return;
    const previous = lastFilledSets(workouts, exerciseId);
    setEntries((prev) => replaceExercise(prev, replacingId, exerciseId, previous));
    // The original, if it stays with its completed sets, is done: let it collapse.
    setManual((prev) => {
      const next = new Map(prev);
      next.delete(replacingId);
      return next;
    });
    setFocusId(exerciseId);
    reveal.current = { id: exerciseId };
    setReplacingId(null);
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

  const toggleSet = (exerciseId: string, set: SetEntry) => {
    // A double-tap on the button that opened the workout must not mark a set.
    if (isGhostTap()) return;
    if (performance.now() - restSkippedAt.current < REST_SKIP_GUARD_MS) return;
    const setKey = `${exerciseId}:${set.setNumber}`;
    updateSet(exerciseId, set.setNumber, { completed: !set.completed });
    if (set.completed) {
      // Undoing the set also undoes the rest it started.
      if (rest?.forSet === setKey) setRest(null);
      return;
    }
    // The only place a rest starts: always, and already running. An unfilled set
    // (0 kg × 0 reps, which history ignores too) was not performed. The last set
    // listed counts as well, because sets are often added one at a time.
    if (set.weightKg > 0 || set.reps > 0) {
      if (restSettings?.sound !== false) unlockRestSound();
      setRest(startRest(clampRestSeconds(restSettings?.seconds), Date.now(), setKey));
      // The countdown makes the bar taller: keep the next set above it.
      reveal.current = { id: exerciseId, nextSet: true };
    }

    const unfinished = (e: WorkoutExerciseEntry) =>
      e.exerciseId === exerciseId
        ? e.sets.some((s) => !s.completed && s.setNumber !== set.setNumber)
        : isUnfinished(e);
    const index = entries.findIndex((e) => e.exerciseId === exerciseId);
    // The next unfinished exercise from here, wrapping around to skipped ones.
    const next = [...entries.slice(index), ...entries.slice(0, index)].find(unfinished);
    if (!next || next.exerciseId === exerciseId) return;
    setFocusId(next.exerciseId);
    if (manual.get(next.exerciseId) === false) {
      setManual((prev) => new Map(prev).set(next.exerciseId, true));
    }
    reveal.current = { id: next.exerciseId };
  };

  const muscleGroups = useMemo<MuscleGroup[]>(
    () => muscleGroupsForExercises(entries.map((e) => e.exerciseId)),
    [entries],
  );

  const totalSets = entries.reduce((n, e) => n + e.sets.length, 0);
  const completedSets = entries.reduce(
    (n, e) => n + e.sets.filter((s) => s.completed).length,
    0,
  );
  const canSave = entries.length > 0;

  const allCollapsed = entries.every((e) => !isOpen(e.exerciseId));

  // Auto-save the in-progress session whenever it changes. Held until we are on
  // the client and until any found-draft conflict is resolved. All state/storage
  // writes happen inside the debounce timer (never synchronously in the effect
  // body). A non-meaningful session (blank/empty) writes nothing and clears any
  // stale draft, so an untouched builder never leaves an annoying restore prompt.
  useEffect(() => {
    if (!mounted || !captured || pendingDraft) return;
    // Left open for hours, the same rules apply as to a draft that is reopened.
    if (latestDraftRef.current) {
      startedOn.current = fromActiveWorkoutDraft(latestDraftRef.current).startedOn;
    }
    const draft = toActiveWorkoutDraft({
      title,
      entries,
      sessionId,
      templateId,
      startedAt,
      startedAtUnknown,
      startedOn: startedOn.current,
      rest,
    });
    const meaningful = hasMeaningfulWorkoutDraft(draft);
    latestDraftRef.current = meaningful ? draft : null;
    const id = setTimeout(() => {
      if (!meaningful) {
        clearActiveWorkoutDraft();
        setSaveStatus("none");
        return;
      }
      setSaveStatus(saveActiveWorkoutDraft(draft) ? "saved" : "failed");
    }, 400);
    return () => clearTimeout(id);
  }, [
    title,
    entries,
    sessionId,
    templateId,
    startedAt,
    startedAtUnknown,
    rest,
    mounted,
    captured,
    pendingDraft,
  ]);

  // Flush the latest draft on unmount / page hide so a fast tab-switch or route
  // change can't lose the final edit caught inside the debounce window. The ref
  // is nulled on final save / discard, so those intentional clears are never
  // resurrected by this flush.
  useEffect(() => {
    const flush = (left = false) => {
      if (latestDraftRef.current) saveActiveWorkoutDraft(latestDraftRef.current, left);
    };
    const onPageHide = () => flush();
    // iOS may end a hidden app without a pagehide event.
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      // If it isn't stored even now, it stays in memory and the app keeps saying so.
      flush(true);
    };
  }, []);

  // Restore the found draft into the builder, then resume auto-save (it re-writes
  // the same slot). Replaces whatever blank/template content was loaded.
  const continuePendingDraft = () => {
    if (!pendingDraft) return;
    const restored = fromActiveWorkoutDraft(pendingDraft);
    setTitle(restored.title);
    setEntries(restored.entries);
    setSessionId(restored.sessionId ?? createId("wk"));
    setTemplateId(restored.templateId);
    setStartedAt(restored.startedAt ?? Date.now());
    setStartedAtUnknown(restored.startedAtUnknown ?? false);
    startedOn.current = restored.startedOn;
    setRest(restored.rest ?? null);
    setFocusId(null);
    setManual(new Map());
    setPendingDraft(null);
  };

  // Discard the found draft and keep the current (blank/template) session, which
  // then auto-saves fresh. Explicit, user-initiated — never silent.
  const discardPendingDraft = () => {
    clearActiveWorkoutDraft();
    latestDraftRef.current = null;
    setDiscardConfirm(false);
    setPendingDraft(null);
    setStartedAt(Date.now());
  };

  const handleSave = () => {
    if (!canSave) return;
    setFinishConfirm(false);
    // Read through the draft, so hours of abandonment don't count here either.
    const live = latestDraftRef.current && fromActiveWorkoutDraft(latestDraftRef.current);
    const start = live?.startedAt ?? startedAt;
    const session: WorkoutSession = {
      id: sessionId,
      // The day it began, also when it ends after midnight. It can be edited later.
      date:
        live?.startedOn ??
        (startedAtUnknown ? todayISO() : toISODate(new Date(startedAt))),
      title: title.trim() || "אימון",
      muscleGroups,
      exercises: entries,
      ...(templateId ? { templateId } : {}),
      ...(startedAtUnknown ? {} : { durationMs: Math.max(0, Date.now() - start) }),
    };
    if (!addWorkout(session)) {
      // Everything stays here and in the draft, to be tried again.
      setSaveError("finish");
      return;
    }
    // The session is now officially in history → its in-progress draft is done.
    setSaveError(null);
    latestDraftRef.current = null;
    clearActiveWorkoutDraft();
    onSaved(session);
  };

  // The finish button is always under the thumb, so an early tap must not end the
  // workout.
  const handleFinish = () => {
    if (completedSets < totalSets) setFinishConfirm(true);
    else handleSave();
  };

  const meaningfulNow = entries.length > 0 || title.trim().length > 0;

  // Cancelling never destroys data by default: the draft is auto-saved and stays
  // recoverable from the hub. We only confirm when there is something to keep,
  // and only an explicit "discard" choice clears the draft.
  const handleCancel = () => {
    if (meaningfulNow) {
      setCancelConfirm(true);
      return;
    }
    onCancel();
  };

  const leaveKeepingDraft = () => {
    setCancelConfirm(false);
    // Leaving is only safe once the draft really is stored.
    if (latestDraftRef.current && !saveActiveWorkoutDraft(latestDraftRef.current)) {
      setSaveStatus("failed");
      setSaveError("leave");
      return;
    }
    onCancel();
  };

  const retryDraft = () => {
    if (!latestDraftRef.current) return;
    setSaveStatus(saveActiveWorkoutDraft(latestDraftRef.current) ? "saved" : "failed");
  };

  const exportWorkout = () => {
    if (latestDraftRef.current) exportWorkoutDraft(latestDraftRef.current);
  };

  const leaveDiscardingDraft = () => {
    clearActiveWorkoutDraft();
    latestDraftRef.current = null;
    setCancelConfirm(false);
    onCancel();
  };

  // An unfinished workout comes first: resume it, delete it, or go back.
  if (pendingDraft) {
    return (
      <div className="space-y-3">
        <DraftRestoreCard
          draft={pendingDraft}
          onContinue={continuePendingDraft}
          onDiscard={() => setDiscardConfirm(true)}
          description="כבר יש אצלך אימון שלא נשמר. אפשר להמשיך אותו, או למחוק את הטיוטה ולהתחיל מחדש."
          discardLabel="מחק טיוטה"
        />
        <Button variant="secondary" className="w-full" onClick={onCancel}>
          חזרה
        </Button>
        <ConfirmDialog
          open={discardConfirm}
          title="למחוק את הטיוטה?"
          description="הטיוטה השמורה של האימון תימחק מהמכשיר הזה. לא ניתן לשחזר אותה."
          confirmLabel="מחק טיוטה"
          tone="danger"
          onConfirm={discardPendingDraft}
          onCancel={() => setDiscardConfirm(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3 [overflow-anchor:none]">
      <WorkoutHeader
        title={title}
        onTitleChange={setTitle}
        startedAt={startedAt}
        completedSets={completedSets}
        totalSets={totalSets}
        saveStatus={saveStatus}
        onExit={handleCancel}
      />

      {saveStatus === "failed" && (
        <div
          data-testid="draft-not-saved"
          className="flex items-center gap-2 rounded-2xl border border-red-500/40 bg-surface py-1 pe-2 ps-3.5 text-[13px] font-semibold text-foreground"
        >
          <span className="min-w-0 flex-1 leading-snug">
            המכשיר לא מאפשר לשמור את האימון. אל תסגור את האפליקציה.
          </span>
          <button type="button" onClick={retryDraft} className="tap h-11 px-2 font-bold text-accent">
            נסה שוב
          </button>
          <button
            type="button"
            onClick={exportWorkout}
            className="tap h-11 px-2 font-bold text-accent"
          >
            ייצוא
          </button>
        </div>
      )}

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
                onClick={() => setAllOpen(allCollapsed)}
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
              aria-label={reordering ? "סיום סידור" : "סדר תרגילים"}
              className={cn(
                "tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-bold transition-colors",
                reordering
                  ? "border-transparent bg-foreground text-background shadow-soft"
                  : "border-border-strong bg-surface-2 text-foreground hover:bg-surface",
              )}
            >
              <GripIcon className="h-4 w-4" />
              {reordering ? "סיום סידור" : "סדר"}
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
        const doneSets = entry.sets.filter((s) => s.completed).length;
        const allDone = !isUnfinished(entry);
        const isActive = entry.exerciseId === activeId;
        const open = isOpen(entry.exerciseId);

        return (
          <section
            key={entry.exerciseId}
            ref={(el) => {
              if (el) cardRefs.current.set(entry.exerciseId, el);
              else cardRefs.current.delete(entry.exerciseId);
            }}
            aria-label={exercise.nameHe}
            data-done={allDone}
            style={workoutIdentity([exercise.muscleGroup]).style}
            className={cn(
              SCROLL_CLEAR,
              "rounded-2xl border bg-surface shadow-soft",
              allDone
                ? "border-emerald-500/40"
                : isActive
                  ? "border-[color:var(--mg)]"
                  : "border-border",
            )}
          >
            <div className="flex items-center gap-1 p-2.5">
              <button
                type="button"
                onClick={() => setPreviewId(entry.exerciseId)}
                aria-label={`תמונה והוראות: ${exercise.nameHe}`}
                aria-haspopup="dialog"
                className="tap relative shrink-0 rounded-2xl"
              >
                <ExerciseImage
                  imagePath={exercise.imagePath}
                  alt=""
                  muscleGroup={exercise.muscleGroup}
                  imageKey={exercise.imageKey}
                  sizes="56px"
                  className="h-14 w-14"
                />
                <span className="absolute bottom-1 end-1 flex h-5 w-5 items-center justify-center rounded-lg bg-black/60 text-white">
                  <ExpandIcon className="h-3 w-3" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => toggleExercise(entry)}
                aria-expanded={open}
                aria-label={`${open ? "הסתר" : "הצג"} סטים: ${exercise.nameHe}, ${doneSets} מתוך ${entry.sets.length} בוצעו`}
                className="tap flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-xl ps-2 pe-1 text-start"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold leading-tight text-foreground">
                    {exercise.nameHe}
                  </span>
                  <span className="mt-1 block text-[12.5px] tabular-nums text-muted">
                    <span className="font-semibold text-[color:var(--mg)]">
                      {MUSCLE_GROUP_LABELS[exercise.muscleGroup]}
                    </span>
                    {" · "}
                    {doneSets}/{entry.sets.length} סטים
                  </span>
                </span>
                {allDone && (
                  <span className="flex shrink-0 items-center gap-1 text-[12.5px] font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckIcon className="h-4 w-4" /> הושלם
                  </span>
                )}
                <ChevronDownIcon
                  className={cn(
                    "h-[18px] w-[18px] shrink-0 text-muted transition-transform",
                    open && "rotate-180",
                  )}
                />
              </button>
              {open && (
                <ActionMenu
                  label={`אפשרויות לתרגיל ${exercise.nameHe}`}
                  actionLabel="הסרת תרגיל"
                  onAction={() => removeExercise(entry.exerciseId)}
                  first={
                    // With every set done there is nothing left to do elsewhere.
                    allDone
                      ? undefined
                      : {
                          label: "החלפת תרגיל",
                          onAction: () => setReplacingId(entry.exerciseId),
                        }
                  }
                  className="tap flex h-11 w-9 items-center justify-center rounded-xl text-muted hover:text-foreground"
                >
                  <MoreIcon className="h-5 w-5" />
                </ActionMenu>
              )}
            </div>

            {open && (
              <div className="px-2.5 pb-2.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
                <p className="px-1 text-[12.5px] text-muted">
                  {previous ? (
                    <>
                      אימון קודם:{" "}
                      <span className="font-semibold text-foreground">
                        {formatHebrewDate(previous.date)}
                      </span>
                    </>
                  ) : (
                    "אין עדיין ביצוע קודם לתרגיל הזה"
                  )}
                </p>
                <ExerciseNote exerciseId={entry.exerciseId} name={exercise.nameHe} />
                </div>
                <div
                  aria-hidden="true"
                  className={cn(
                    SET_COLUMNS,
                    "px-1 pb-1 text-center text-[12px] font-semibold text-muted",
                  )}
                >
                  <span>סט</span>
                  <span>קודם</span>
                  <span>ק&quot;ג</span>
                  <span>חזרות</span>
                  <span>בוצע</span>
                </div>

                <div className="space-y-1">
                  {entry.sets.map((set) => {
                    // Matched by set number: a skipped set leaves a gap, not a shift.
                    const last = previous?.sets.find((s) => s.setNumber === set.setNumber);
                    return (
                      <div
                        key={set.setNumber}
                        className={cn(
                          SET_COLUMNS,
                          "rounded-2xl p-1 transition-colors",
                          set.completed && "bg-emerald-500/12",
                        )}
                      >
                        <ActionMenu
                          label={`אפשרויות לסט ${set.setNumber}`}
                          actionLabel={`הסרת סט ${set.setNumber}`}
                          onAction={() => removeSet(entry.exerciseId, set.setNumber)}
                          align="start"
                          className={cn(
                            "tap flex h-11 w-full items-center justify-center gap-0.5 rounded-xl text-[15px] font-bold tabular-nums",
                            set.completed
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-foreground",
                          )}
                        >
                          {set.setNumber}
                          <ChevronDownIcon className="h-3 w-3 opacity-60" />
                        </ActionMenu>
                        {last ? (
                          <button
                            type="button"
                            disabled={set.completed}
                            onClick={() =>
                              updateSet(entry.exerciseId, set.setNumber, {
                                weightKg: last.weightKg,
                                reps: last.reps,
                              })
                            }
                            aria-label={`העתק ביצוע קודם לסט ${set.setNumber}: ${last.weightKg} ק"ג, ${last.reps} חזרות`}
                            className="tap h-11 rounded-xl bg-[color:var(--accent-strength-soft)] text-[13px] font-bold tabular-nums text-[color:var(--accent-strength)] disabled:bg-transparent disabled:font-semibold disabled:text-muted"
                          >
                            <span dir="ltr">{formatSetsSummary([last])}</span>
                          </button>
                        ) : (
                          <span className="text-center text-[15px] text-muted">
                            <span aria-hidden="true">–</span>
                            <span className="sr-only">אין ביצוע קודם</span>
                          </span>
                        )}
                        <SetInput
                          inputMode="decimal"
                          aria-label={`משקל (ק"ג), סט ${set.setNumber}`}
                          completed={set.completed}
                          value={set.weightKg}
                          onValueChange={(weightKg) =>
                            updateSet(entry.exerciseId, set.setNumber, { weightKg })
                          }
                        />
                        <SetInput
                          inputMode="numeric"
                          aria-label={`חזרות, סט ${set.setNumber}`}
                          completed={set.completed}
                          value={set.reps}
                          onValueChange={(reps) =>
                            updateSet(entry.exerciseId, set.setNumber, { reps })
                          }
                        />
                        <button
                          type="button"
                          onClick={() => toggleSet(entry.exerciseId, set)}
                          aria-label="סימון סט כבוצע"
                          aria-pressed={set.completed}
                          className={cn(
                            SCROLL_CLEAR,
                            "tap flex h-11 w-11 items-center justify-center rounded-xl border",
                            set.completed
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
                  onClick={() => addSet(entry.exerciseId)}
                  className="tap mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-surface-2 text-[14px] font-bold text-foreground"
                >
                  <PlusIcon className="h-4 w-4" /> הוספת סט
                </button>
              </div>
            )}
          </section>
        );
        })
      )}

      {!reordering && (
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="tap flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong text-[14.5px] font-bold text-foreground hover:bg-surface-2"
        >
          <PlusIcon className="h-5 w-5 text-[color:var(--accent-strength)]" />
          {entries.length === 0 ? "בחר תרגיל ראשון" : "הוסף עוד תרגיל"}
        </button>
      )}

      {canSave && (
        <WorkoutDock
          rest={rest}
          onRestChange={setRest}
          onSkipRest={skipRest}
          onFinish={handleFinish}
        />
      )}

      {previewExercise && (
        <ExercisePreview exercise={previewExercise} onClose={closePreview} />
      )}

      {pickerOpen && (
        <ExercisePicker
          onClose={() => setPickerOpen(false)}
          onAdd={addExercise}
          selectedIds={usedIds}
          recentIds={recentIds}
        />
      )}

      {replacingEntry && replacingExercise && (
        <ExercisePicker
          onClose={() => setReplacingId(null)}
          onAdd={replaceWith}
          selectedIds={usedIds}
          replacing={{
            exercise: replacingExercise,
            completedSets: replacingEntry.sets.filter((s) => s.completed).length,
            suggestions: suggestAlternatives(replacingExercise, library, usedIds),
          }}
        />
      )}

      <ConfirmDialog
        open={finishConfirm}
        title="לסיים את האימון?"
        description={`${totalSets - completedSets} סטים עוד לא סומנו כבוצעו. הם יישמרו עם הערכים שמופיעים בהם.`}
        confirmLabel="סיים ושמור"
        cancelLabel="המשך להתאמן"
        onConfirm={handleSave}
        onCancel={() => setFinishConfirm(false)}
      />

      <ConfirmDialog
        open={saveError !== null}
        title={saveError === "leave" ? "הטיוטה לא נשמרה" : "האימון לא נשמר"}
        description="המכשיר לא אפשר לשמור, למשל כי האחסון מלא. האימון נשאר פתוח כאן ולא אבד."
        confirmLabel="נסה שוב"
        cancelLabel="חזרה לאימון"
        onConfirm={() => {
          const retry = saveError === "leave" ? leaveKeepingDraft : handleSave;
          setSaveError(null);
          retry();
        }}
        onCancel={() => setSaveError(null)}
        extraAction={{ label: "ייצוא האימון לקובץ", onClick: exportWorkout, safe: true }}
      />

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
