"use client";
import { useEffect } from "react";
// Guarda la app en el dispositivo para que abra sin internet.
export default function SW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then((r) => {
      const urls = performance.getEntriesByType("resource").map((e) => e.name).filter((u) => u.startsWith(location.origin + "/_next/static/"));
      r.active?.postMessage({ guarda: urls });
    }).catch(() => {});
  }, []);
  return null;
}
