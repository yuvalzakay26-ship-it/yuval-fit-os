"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { TrashIcon } from "@/components/ui/icons";

/** Room to leave below the menu: the bottom navigation and the workout dock. */
const BOTTOM_CLEARANCE = 240;

/**
 * A button that opens a one-action menu, so destructive actions take a second,
 * deliberate tap. Opens upwards near the bottom of the screen; Escape or a tap
 * elsewhere closes it.
 */
export function ActionMenu({
  label,
  actionLabel,
  onAction,
  align = "end",
  className,
  children,
}: {
  /** Accessible name of the trigger. */
  label: string;
  actionLabel: string;
  onAction: () => void;
  /** Which edge of the trigger the menu lines up with. */
  align?: "start" | "end";
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState<"up" | "down" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const item = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    item.current?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "Tab") return;
      setOpen(null);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    const bottom = trigger.current?.getBoundingClientRect().bottom ?? 0;
    const next = bottom > window.innerHeight - BOTTOM_CLEARANCE ? "up" : "down";
    setOpen(open ? null : next);
  };

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        aria-controls={open ? menuId : undefined}
        className={className}
      >
        {children}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className={cn(
            "animate-fade-in absolute z-30 rounded-2xl border border-border bg-surface-raised p-1 shadow-float",
            align === "start" ? "start-0" : "end-0",
            open === "up" ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          <button
            ref={item}
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(null);
              onAction();
            }}
            className="tap flex h-11 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-[14px] font-semibold text-red-600 outline-none hover:bg-red-500/10 focus-visible:bg-red-500/10 dark:text-red-400"
          >
            <TrashIcon className="h-4 w-4" />
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
