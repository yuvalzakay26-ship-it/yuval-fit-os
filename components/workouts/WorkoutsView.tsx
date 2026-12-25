"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  WorkoutTemplate,
  WorkoutExerciseEntry,
  WorkoutSession,
} from "@/lib/fitness-types";
import { usePersonalProfile } from "@/lib/personal-profile";
import { getWorkoutRecommendation } from "@/lib/workout-recommendation";
import {
  addTemplateFromSession,
  removeTemplate,
  removeWorkout,
  useWorkoutTemplates,
  useWorkouts,
} from "@/lib/fitness-store";
import {
  clearActiveWorkoutDraft,
  fromActiveWorkoutDraft,
  getActiveWorkoutDraft,
  hasMeaningfulWorkoutDraft,
  useActiveWorkoutDraft,
  useIsClient,
} from "@/lib/active-workout-draft";
import { lastFilledSets } from "@/lib/analytics";
import { useToday } from "@/lib/use-today";
import { getExerciseById } from "@/lib/seed-exercises";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, PageHeader } from "@/components/ui/PageHeader";
import {
  CopyIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { WorkoutBuilder, type BuilderSeed } from "./WorkoutBuilder";
import { HubTabPanel, HubTabs, parseHubTab, type HubTab } from "./HubTabs";
import { DraftResumeBar, TodayActions } from "./TodayActions";
import { WeeklyPlanCard } from "./WeeklyPlanCard";
import { WorkoutDetail } from "./WorkoutDetail";
import { WorkoutHistory } from "./WorkoutHistory";
import { TemplateRow } from "./TemplateRow";
import { TemplateEditor } from "./TemplateEditor";
import { WorkoutCompletionCard } from "./WorkoutCompletionCard";

function emptySets(count: number): WorkoutExerciseEntry["sets"] {
  return Array.from({ length: count }, (_, i) => ({
    setNumber: i + 1,
    weightKg: 0,
    reps: 0,
    completed: false,
  }));
}

export function WorkoutsView() {
  const searchParams = useSearchParams();
  const workouts = useWorkouts();
  useToday();
  const templates = useWorkoutTemplates();
  const [building, setBuilding] = useState(
    () => searchParams.get("new") === "1",
  );
  const [builderSeed, setBuilderSeed] = useState<BuilderSeed | null>(null);
  // Name of the template this workout was started from, for the completion card.
  const [builderSource, setBuilderSource] = useState<string | null>(null);
  // True only when the builder was opened by *restoring* the auto-saved draft,
  // so it can resume the existing draft slot instead of treating it as a
  // conflict. Reset on every other open and on close.
  const [resumingDraft, setResumingDraft] = useState(false);
  // null = closed, "new" = creating, otherwise the template being edited.
  const [editingTemplate, setEditingTemplate] = useState<
    WorkoutTemplate | "new" | null
  >(null);

  // First Workout Completion Experience — a calm, non-blocking success card shown
  // on the hub right after a save. Captures the just-saved session plus the two
  // pieces of builder-local context (template name + whether the start came from
  // the recommendation) so the confirmation can be specific. Pure local UI state:
  // nothing here is persisted, and it carries no new draft/schema field. See
  // docs/WORKOUT_COMPLETION_EXPERIENCE.md.
  const [completed, setCompleted] = useState<{
    session: WorkoutSession;
    sourceLabel: string | null;
    fromRecommendation: boolean;
  } | null>(null);

  // The current local active-workout draft, surfaced as a restore prompt on the
  // hub so returning users see "you have an unsaved workout". Reactive + SSR-safe
  // (null on the server, real value after hydration). See `lib/active-workout-draft.ts`.
  const draft = useActiveWorkoutDraft();
  const openDraft = hasMeaningfulWorkoutDraft(draft) ? draft : null;
  const [discardOpen, setDiscardOpen] = useState(false);

  // Whether it was the recommended template, for the completion card.
  const [startedFromRecommendation, setStartedFromRecommendation] =
    useState(false);

  // Workout Recommendation V1 — deterministic, local-only mapping of the saved
  // personal profile onto one existing template. Reactive + SSR-safe (profile is
  // null on the server / first hydration, so the card renders the no-profile CTA
  // until the real value swaps in). See lib/workout-recommendation.ts.
  const profile = usePersonalProfile();
  const recommendation = useMemo(
    () => getWorkoutRecommendation(profile, templates),
    [profile, templates],
  );

  const recommended =
    recommendation.status === "ok" ? recommendation.recommendation : null;

  // The tab lives in the URL, so other screens can link straight to one.
  const tab = parseHubTab(searchParams.get("tab"));
  const showTab = (next: HubTab) =>
    window.history.replaceState(
      null,
      "",
      next === "week" ? "/workouts" : `/workouts?tab=${next}`,
    );

  // A saved workout's full view is in the URL too, so Back returns to the list.
  const detailId = tab === "history" ? searchParams.get("workout") : null;
  const detail = detailId ? workouts.find((w) => w.id === detailId) : undefined;
  const openedDetail = useRef(false);
  const openDetail = (id: string) => {
    openedDetail.current = true;
    window.history.pushState(
      null,
      "",
      `/workouts?tab=history&workout=${encodeURIComponent(id)}`,
    );
  };
  const closeDetail = () => {
    if (openedDetail.current) window.history.back();
    else showTab("history");
    openedDetail.current = false;
  };

  // `?start=<templateId>` (Today's planned workout) opens the builder directly.
  // Handled once, after hydration, when the stored templates are readable.
  const isClient = useIsClient();
  const [startId, setStartId] = useState(() => searchParams.get("start"));

  const openBuilder = (seed: BuilderSeed | null, source: string | null = null) => {
    setBuilderSeed(seed);
    setBuilderSource(source);
    setResumingDraft(false);
    setEditingTemplate(null);
    setStartedFromRecommendation(false);
    // Starting a new session clears any lingering completion card from the last
    // save, so the two never stack.
    setCompleted(null);
    setBuilding(true);
  };

  const closeBuilder = () => {
    setBuilding(false);
    setBuilderSeed(null);
    setBuilderSource(null);
    setResumingDraft(false);
    setStartedFromRecommendation(false);
  };

  // Final save succeeded: capture the just-saved session plus the builder-local
  // context (template name + recommendation origin) BEFORE closeBuilder resets
  // that state, then return to the hub where the completion card renders. The
  // builder already added the session to history and cleared its draft.
  const handleWorkoutSaved = (session: WorkoutSession) => {
    setCompleted({
      session,
      sourceLabel: builderSource,
      fromRecommendation: startedFromRecommendation,
    });
    closeBuilder();
    showTab("week");
  };

  // The normal start, remembered so the completion card can mention it.
  const startFromRecommendation = (template: WorkoutTemplate) => {
    startFromTemplate(template);
    setStartedFromRecommendation(true);
  };

  // Resume the auto-saved draft: open the builder seeded from it, in resume mode.
  const continueDraft = () => {
    const current = getActiveWorkoutDraft();
    if (!current) return;
    setBuilderSeed(fromActiveWorkoutDraft(current));
    setBuilderSource(null);
    setResumingDraft(true);
    setEditingTemplate(null);
    setCompleted(null);
    setBuilding(true);
  };

  // Explicit discard from the hub (after a confirm) — clears the draft slot. The
  // draft store notifies, so the banner disappears on its own.
  const discardDraft = () => {
    clearActiveWorkoutDraft();
    setDiscardOpen(false);
  };

  const startFromTemplate = (template: WorkoutTemplate) => {
    const entries: WorkoutExerciseEntry[] = template.exerciseIds
      .filter((id) => getExerciseById(id))
      .map((exerciseId) => {
        // Prefill from the last logged sets (done or not) so the user only adjusts;
        // fall back to empty sets when the exercise was never logged.
        const previous = lastFilledSets(workouts, exerciseId);
        const sets = previous
          ? previous.map((s, i) => ({
              setNumber: i + 1,
              weightKg: s.weightKg,
              reps: s.reps,
              completed: false,
            }))
          : emptySets(template.defaultSetCount ?? 3);
        return { exerciseId, sets };
      });
    openBuilder(
      { title: template.title, entries, templateId: template.id },
      template.title,
    );
  };

  if (isClient && startId) {
    setStartId(null);
    const template = templates.find((t) => t.id === startId);
    if (template) startFromTemplate(template);
  }

  // Drop the consumed param so a refresh doesn't start the same workout again.
  const hasStartParam = searchParams.has("start");
  useEffect(() => {
    if (hasStartParam) window.history.replaceState(null, "", "/workouts");
  }, [hasStartParam]);

  const duplicateLastWorkout = () => {
    const latest = workouts[0];
    if (!latest) return;
    openBuilder({
      title: latest.title,
      templateId: latest.templateId,
      entries: latest.exercises.map((entry) => ({
        exerciseId: entry.exerciseId,
        sets: entry.sets.map((s, i) => ({
          setNumber: i + 1,
          weightKg: s.weightKg,
          reps: s.reps,
          completed: false,
        })),
      })),
    });
  };

  return (
    <div className="space-y-4">
      {building || detail ? (
        <h1 className="sr-only">אימונים</h1>
      ) : (
        <PageHeader title="אימונים" className="mb-0" />
      )}
      {building ? (
        <WorkoutBuilder
          initial={builderSeed}
          resumed={resumingDraft}
          onSaved={handleWorkoutSaved}
          onCancel={closeBuilder}
        />
      ) : editingTemplate ? (
        <TemplateEditor
          template={editingTemplate === "new" ? null : editingTemplate}
          onClose={() => setEditingTemplate(null)}
        />
      ) : detail ? (
        <WorkoutDetail key={detail.id} session={detail} onClose={closeDetail} />
      ) : (
        <>
          <HubTabs active={tab} onChange={showTab} />
          {/* On the weekly tab TodayActions offers this, unless a save replaced it. */}
          {openDraft && (tab !== "week" || completed) && (
            <DraftResumeBar
              draft={openDraft}
              onResume={continueDraft}
              onDiscard={() => setDiscardOpen(true)}
            />
          )}
          <HubTabPanel active={tab}>
            {tab === "week" && (
              <>
                {completed ? (
                  <WorkoutCompletionCard
                    session={completed.session}
                    sourceLabel={completed.sourceLabel}
                    fromRecommendation={completed.fromRecommendation}
                    onStartAnother={() => openBuilder(null)}
                    onViewHistory={() => showTab("history")}
                    onDismiss={() => setCompleted(null)}
                  />
                ) : (
                  <TodayActions
                    draft={openDraft}
                    onResume={continueDraft}
                    onDiscard={() => setDiscardOpen(true)}
                    onStartTemplate={startFromTemplate}
                    onStartFree={() => openBuilder(null)}
                  />
                )}
                <WeeklyPlanCard
                  onStartTemplate={startFromTemplate}
                  onCreateTemplate={() => setEditingTemplate("new")}
                />
              </>
            )}

            {tab === "templates" && (
              <>
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => setEditingTemplate("new")}
                >
                  <PlusIcon className="h-4 w-4" /> תבנית חדשה
                </Button>
                {templates.length === 0 ? (
                  <EmptyState
                    title="אין תבניות עדיין"
                    description="צור תבנית כדי להתחיל אימונים חוזרים בלחיצה אחת."
                  />
                ) : (
                  <Card className="p-0!">
                    <ul className="divide-y divide-border">
                      {templates.map((template) => {
                        const isRecommended = template.id === recommended?.templateId;
                        return (
                          <TemplateRow
                            key={template.id}
                            template={template}
                            recommendedFor={
                              isRecommended ? (recommended?.reasons[0] ?? "") : undefined
                            }
                            onStart={() =>
                              isRecommended
                                ? startFromRecommendation(template)
                                : startFromTemplate(template)
                            }
                            onEdit={() => setEditingTemplate(template)}
                            onDelete={() => removeTemplate(template.id)}
                          />
                        );
                      })}
                    </ul>
                  </Card>
                )}
              </>
            )}

            {tab === "history" &&
              (workouts.length === 0 ? (
                <EmptyState
                  title="אין אימונים עדיין"
                  description="אימונים שתשמור יופיעו כאן."
                />
              ) : (
                <>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={duplicateLastWorkout}
                  >
                    <CopyIcon className="h-4 w-4" /> שכפל אימון אחרון
                  </Button>
                  <WorkoutHistory
                    workouts={workouts}
                    onOpen={openDetail}
                    onDelete={(id) => removeWorkout(id)}
                    onSaveAsTemplate={(session) => addTemplateFromSession(session)}
                  />
                </>
              ))}
          </HubTabPanel>
        </>
      )}

      <ConfirmDialog
        open={discardOpen}
        title="למחוק את הטיוטה?"
        description="הטיוטה השמורה של האימון תימחק מהמכשיר הזה. לא ניתן לשחזר אותה."
        confirmLabel="מחק טיוטה"
        cancelLabel="ביטול"
        tone="danger"
        onConfirm={discardDraft}
        onCancel={() => setDiscardOpen(false)}
      />
    </div>
  );
}
