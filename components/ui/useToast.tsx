"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useIsClient } from "@/lib/active-workout-draft";

const PLAIN_MS = 2200;
/** Long enough to read, decide and reach the button. */
const UNDO_MS = 6000;

/**
 * One short confirmation above the bottom navigation, optionally with undo. Render the
 * returned element once. It is portaled, since page content is a containing block for
 * fixed elements.
 */
export function useToast() {
  const isClient = useIsClient();
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, onUndo });
    timer.current = setTimeout(() => setToast(null), onUndo ? UNDO_MS : PLAIN_MS);
  }, []);

  const element = isClient
    ? createPortal(
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
          style={{ bottom: "calc(var(--bottom-nav-height) + 8px)" }}
        >
          {toast && (
            <div className="animate-fade-up pointer-events-auto flex min-h-12 w-full max-w-sm items-center justify-between gap-3 rounded-2xl border border-border-strong bg-surface-raised px-4 text-[13.5px] font-semibold text-foreground shadow-float">
              <span className="min-w-0 truncate">{toast.message}</span>
              {toast.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onUndo?.();
                    setToast(null);
                  }}
                  className="tap -me-2 h-11 shrink-0 px-3 font-bold text-[color:var(--accent-nutrition)]"
                >
                  ביטול
                </button>
              )}
            </div>
          )}
        </div>,
        document.body,
      )
    : null;

  return { toast: element, showToast };
}
