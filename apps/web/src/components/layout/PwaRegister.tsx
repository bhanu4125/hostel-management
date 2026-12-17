"use client";

import { useEffect } from "react";

/**
 * Registers the PWA service worker (production builds only — a dev
 * service worker would fight Next's HMR). Failures are silent: the app
 * works fully without the shell cache.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env["NODE_ENV"] !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  return null;
}
