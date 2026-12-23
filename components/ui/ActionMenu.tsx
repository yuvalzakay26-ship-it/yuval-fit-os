"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { RefreshIcon, TrashIcon } from "@/components/ui/icons";

/** Room to leave below the menu: the bottom navigation and the workout dock. */
const BOTTOM_CLEARANCE = 240;

/**
 * A button that opens a small menu, so destructive actions take a second, deliberate
 * tap. `first` adds an action above the destructive one. Opens upwards near the bottom of the screen; Escape or a tap
 * elsewhere closes it.
 */
export function ActionMenu({
  label,
  actionLabel,
  onAction,
  first,
  align = "end",
  className,
  children,
}: {
  /** Accessible name of the trigger. */
  label: string;
  actionLabel: string;
  onAction: () => void;
  first?: {
    label: string;
    onAction: () => void;
    icon?: (props: { className?: string }) => React.ReactElement;
  };
  /** Which edge of the trigger the menu lines up with. */
  align?: "start" | "end";
  className?: string;
  children: React.ReactNode;
}) {
  const FirstIcon = first?.icon ?? RefreshIcon;
  const [open, setOpen] = useState<"up" | "down" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector("button")?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items = [...(menu.current?.querySelectorAll("button") ?? [])];
        items.find((el) => el !== document.activeElement)?.focus({ preventScroll: true });
        return;
      }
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
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={label}
          className={cn(
            "animate-fade-in absolute z-30 rounded-2xl border border-border bg-surface-raised p-1 shadow-float",
            align === "start" ? "start-0" : "end-0",
            open === "up" ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          {first && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(null);
                first.onAction();
              }}
              className="tap flex h-11 w-full items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-[14px] font-semibold text-foreground outline-none hover:bg-surface-2 focus-visible:bg-surface-2"
            >
              <FirstIcon className="h-4 w-4" />
              {first.label}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(null);
              onAction();
            }}
            className="tap flex h-11 w-full items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-[14px] font-semibold text-red-600 outline-none hover:bg-red-500/10 focus-visible:bg-red-500/10 dark:text-red-400"
          >
            <TrashIcon className="h-4 w-4" />
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
