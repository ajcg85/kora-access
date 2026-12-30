"use client";
import { useEffect } from "react";
import { salir } from "./useSesion";
// Paneles con datos de muchos: se cierran tras 20 minutos sin uso.
const QUIETO = 20 * 60000, K = "kora-admin-uso";
export const cerrar = () => { localStorage.removeItem(K); salir(); };
export default function useQuieto() {
  useEffect(() => { let u = Date.now(); try { const g = +localStorage.getItem(K); if (g && u - g > QUIETO) { cerrar(); return; } } catch {}
    const toca = () => { if (Date.now() - u > 3000) { u = Date.now(); localStorage.setItem(K, u); } }; localStorage.setItem(K, u);
    const mira = () => { if (Date.now() - Math.max(u, +localStorage.getItem(K) || 0) > QUIETO) cerrar(); }, t = setInterval(mira, 15000), ev = ["pointerdown", "keydown", "scroll", "touchstart"]; ev.forEach((e) => addEventListener(e, toca, { passive: true, capture: true })); document.addEventListener("visibilitychange", mira);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", mira); ev.forEach((e) => removeEventListener(e, toca, { capture: true })); }; }, []);
}
