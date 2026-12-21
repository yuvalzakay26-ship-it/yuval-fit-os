"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { WeeklyPlanDay, WorkoutTemplate } from "@/lib/fitness-types";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { cn } from "@/lib/utils";
import { WEEKDAY_NAMES, type PlanWeekDay } from "@/lib/weekly-plan";
import { Button } from "@/components/ui/Button";
import { CheckIcon, PlayIcon, PlusIcon, XIcon } from "@/components/ui/icons";

function Option({
  label,
  detail,
  selected,
  onSelect,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "tap flex min-h-12 w-full items-center gap-3 rounded-xl border px-3.5 py-2 text-start",
        selected
          ? "border-[color:var(--accent-strength)] bg-[color:var(--accent-strength-soft)]"
          : "border-border bg-surface-2",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-bold text-foreground">
          {label}
        </span>
        {detail && <span className="block text-[12px] text-muted">{detail}</span>}
      </span>
      {selected && (
        <CheckIcon className="h-4 w-4 shrink-0 text-[color:var(--accent-strength)]" />
      )}
    </button>
  );
}

/** Bottom sheet for one weekday: assign a template, mark rest, or clear the day. */
export function PlanDaySheet({
  day,
  templates,
  onSelect,
  onStart,
  onCreateTemplate,
  onClose,
}: {
  day: PlanWeekDay;
  templates: WorkoutTemplate[];
  onSelect: (plan: WeeklyPlanDay | null) => void;
  onStart: (template: WorkoutTemplate) => void;
  onCreateTemplate: () => void;
  onClose: () => void;
}) {
  useBodyScrollLock();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { plan, template } = day;
  const title = day.weekday === 6 ? "שבת" : `יום ${WEEKDAY_NAMES[day.weekday]}`;

  return createPortal(
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`תכנון ${title}`}
      className="fixed inset-0 z-[70] flex items-end justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:items-center"
    >
      <button
        type="button"
        aria-label="סגירה"
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
      />
      <div className="relative flex max-h-[80dvh] w-full max-w-[24rem] flex-col rounded-3xl border border-border bg-surface-raised p-5 shadow-float">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-extrabold leading-tight text-foreground">
              {title}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted">חוזר בכל שבוע</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="tap -me-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-full text-muted"
          >
            <XIcon className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* A past day can still be made up; a future one hasn't come due. */}
        {template && !day.session && (day.isToday || day.isPast) && (
          <Button
            className="strength-gradient mt-3 w-full shrink-0 shadow-glow-strength"
            onClick={() => onStart(template)}
          >
            <PlayIcon className="h-[18px] w-[18px]" /> התחל אימון עכשיו
          </Button>
        )}

        <div className="-mx-1 mt-3 min-h-0 space-y-2 overflow-y-auto px-1">
          {templates.map((t) => (
            <Option
              key={t.id}
              label={t.title}
              detail={`${t.exerciseIds.length} תרגילים`}
              selected={plan?.type === "workout" && plan.templateId === t.id}
              onSelect={() =>
                onSelect({ type: "workout", templateId: t.id, title: t.title })
              }
            />
          ))}
          {templates.length === 0 && (
            <Button variant="secondary" className="w-full" onClick={onCreateTemplate}>
              <PlusIcon className="h-4 w-4" /> צור תבנית ראשונה
            </Button>
          )}
          <Option
            label="יום מנוחה"
            selected={plan?.type === "rest"}
            onSelect={() => onSelect({ type: "rest" })}
          />
          <Option
            label="ללא תכנון"
            selected={!plan}
            onSelect={() => onSelect(null)}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
