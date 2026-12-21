"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Marks the extra history entry that absorbs one browser Back. */
const GUARD = "yfosUnsavedGuard";
const onGuardEntry = () => !!window.history.state?.[GUARD];

/**
 * Asks before unsaved edits are lost to browser Back, an in-app link, or closing or
 * reloading the page. Back can't be cancelled, so the first edit adds a history entry
 * with the same URL: Back lands on the page itself, and we return to that entry.
 *
 * `blocked` is set while the question should be shown. Every normal way out (save,
 * cancel) must go through `release`, which removes the entry first. `onDiscard` closes
 * the editor once the user agrees to leave with Back.
 */
export function useUnsavedGuard(dirty: boolean, onDiscard: () => void) {
  const router = useRouter();
  const [blocked, setBlocked] = useState<{ leave: () => void } | null>(null);
  /** What to do once the extra entry is gone; set only while that is under way. */
  const afterRelease = useRef<(() => void) | null>(null);

  const release = useCallback((then: () => void) => {
    if (afterRelease.current) return;
    if (!onGuardEntry()) return then();
    afterRelease.current = then;
    window.history.back();
  }, []);

  useEffect(() => {
    if (dirty && !onGuardEntry()) window.history.pushState({ [GUARD]: true }, "");
    const { href } = window.location;

    const onPopState = (e: PopStateEvent) => {
      const then = afterRelease.current;
      if (then) {
        afterRelease.current = null;
        then();
      } else if (e.state?.[GUARD] || window.location.href !== href) {
        return;
      } else if (dirty) {
        window.history.forward();
        setBlocked({
          leave: () =>
            release(() => {
              onDiscard();
              window.history.back();
            }),
        });
      } else {
        // The edits were undone by hand: Back does what it would have done.
        window.history.back();
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [dirty, onDiscard, release]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    // Capture phase: before next/link handles the click.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!link || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href);
      // Leaving the site is covered by beforeunload.
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      const path = url.pathname + url.search + url.hash;
      setBlocked({
        // Replacing drops the extra entry.
        leave: () => (onGuardEntry() ? router.replace(path) : router.push(path)),
      });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, router]);

  const stay = useCallback(() => setBlocked(null), []);
  return { blocked, stay, release };
}
