"use client";

import { useEffect } from "react";
import { getFoodLogs, getWaterLogs, getWorkouts } from "@/lib/storage";
import { requestPersistence } from "@/lib/offline-status";

/**
 * Ask for persistent storage once there is something to keep. Firefox shows the user a
 * question, which must not come out of nowhere, so there it is only asked from /backup.
 */
async function keepDataIfAny() {
  if (/firefox/i.test(navigator.userAgent)) return;
  if (getWorkouts().length + getFoodLogs().length + getWaterLogs().length === 0) return;
  await requestPersistence();
}

/**
 * Registers the service worker in production only. In development it actively
 * unregisters any existing worker so local changes are never served stale.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations?.()
        .then((regs) => regs.forEach((reg) => reg.unregister()))
        .catch(() => {});
      return;
    }

    const register = () => {
      navigator.serviceWorker
        // Never judge "is there an update?" by an HTTP-cached copy.
        .register("/sw.js", { updateViaCache: "none" })
        .catch(() => {});
      void keepDataIfAny();
    };
    // Register after load so it never competes with first paint.
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
