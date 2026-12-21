"use client";

import { useEffect, useState } from "react";

export function canWakeLock(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

/**
 * Keeps the screen on while mounted and `enabled`. The browser drops the lock whenever
 * the page is hidden, so it is requested again on return. Returns whether the device
 * refused, e.g. in battery saver.
 */
export function useWakeLock(enabled: boolean): boolean {
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (!enabled || !canWakeLock()) return;
    let stopped = false;
    let pending = false;
    let lock: WakeLockSentinel | null = null;
    const release = (held: WakeLockSentinel | null) => void held?.release().catch(() => {});

    const acquire = async () => {
      if (stopped || pending || document.visibilityState !== "visible") return;
      if (lock && !lock.released) return;
      pending = true;
      try {
        const held = await navigator.wakeLock.request("screen");
        // The workout may have ended while the request was open.
        if (stopped) release(held);
        else {
          lock = held;
          setRefused(false);
        }
      } catch {
        if (!stopped) setRefused(true);
      } finally {
        pending = false;
      }
    };

    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", acquire);
      release(lock);
    };
  }, [enabled]);

  return enabled && refused;
}
