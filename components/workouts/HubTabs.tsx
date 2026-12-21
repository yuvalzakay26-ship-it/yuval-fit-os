"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

export type HubTab = "week" | "templates" | "history";

const TABS: Array<{ id: HubTab; label: string }> = [
  { id: "week", label: "השבוע שלי" },
  { id: "templates", label: "תבניות" },
  { id: "history", label: "היסטוריה" },
];

/** Unknown or missing values fall back to the weekly plan. */
export function parseHubTab(value: string | null): HubTab {
  return TABS.find((t) => t.id === value)?.id ?? "week";
}

/** The hub's tab bar. The active tab's content goes in {@link HubTabPanel}. */
export function HubTabs({
  active,
  onChange,
}: {
  active: HubTab;
  onChange: (tab: HubTab) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const index = TABS.findIndex((t) => t.id === active);
    // RTL: the next tab is on the left.
    const next =
      e.key === "ArrowLeft"
        ? (index + 1) % TABS.length
        : e.key === "ArrowRight"
          ? (index + TABS.length - 1) % TABS.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? TABS.length - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(TABS[next].id);
    listRef.current?.querySelectorAll<HTMLElement>("[role=tab]")[next].focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="אימונים"
      onKeyDown={onKeyDown}
      className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface-2 p-1"
    >
      {TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`workouts-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls="workouts-panel"
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              "tap h-11 rounded-xl text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]",
              selected
                ? "bg-surface font-bold text-[color:var(--accent-strength)] shadow-soft dark:bg-[color:var(--accent-strength-soft)]"
                : "font-semibold text-muted",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function HubTabPanel({
  active,
  children,
}: {
  active: HubTab;
  children: React.ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id="workouts-panel"
      aria-labelledby={`workouts-tab-${active}`}
      className="space-y-4"
    >
      {children}
    </div>
  );
}
