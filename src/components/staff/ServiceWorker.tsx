"use client";

import { useEffect } from "react";

/** Registers the app's service worker (static files only; see public/staff/sw.js). */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // development: no worker, so code changes are never served from a cache
    if (process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/staff/sw.js", { scope: "/staff/" }).catch(() => {});
  }, []);
  return null;
}
