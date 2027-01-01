"use client";

import { useEffect } from "react";

/** Registers the worker that keeps opened pages usable offline. Development builds change too often for it. */
export function OfflineWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // Blocked storage or a private window: the site works the same, only not offline.
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
