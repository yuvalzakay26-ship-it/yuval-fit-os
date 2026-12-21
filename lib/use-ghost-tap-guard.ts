"use client";

import { useLayoutEffect, useRef } from "react";

const GHOST_TAP_MS = 400;

/**
 * Returns a check that is true just after the component appeared. The second tap
 * of a double-tap can land on a control that replaced the one being tapped; no
 * one can deliberately press something that new.
 */
export function useGhostTapGuard(): () => boolean {
  const shownAt = useRef(0);
  useLayoutEffect(() => {
    shownAt.current = performance.now();
  }, []);
  return () => performance.now() - shownAt.current < GHOST_TAP_MS;
}
