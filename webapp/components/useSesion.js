"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase, rpc, errorText } from "../lib/supabase";

export const RUTA = { residente: "/residente", seguridad: "/seguridad", admin: "/admin", kora: "/kora" };
const guarda = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const lee = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const clave = (m) => `${m.rol}:${m.fracc.id}:${m.casa?.id || ""}`;
export const recuerda = (m) => guarda("kora-ultimo-" + m.rol, clave(m));
export async function salir() { await supabase.auth.signOut({ scope: "local" }).catch(() => {}); location.replace("/"); }

// Entra quien tiene cuenta y ese perfil. A los demas los manda a donde si les toca.
export default function useSesion(rol) {
  const [lista, setLista] = useState(null), [sel, setSel] = useState(null), [error, setError] = useState("");
  const carga = useCallback(async () => {
    try {
      setError("");
      const { data, error: e } = await supabase.auth.getSession();
      if (e) throw e;
      if (!data.session) return location.replace("/");
      const todos = await rpc("mi_sesion"), mios = todos.filter((m) => m.rol === rol);
      if (!mios.length) return location.replace(todos.length ? RUTA[todos[0].rol] : "/?sin=1");
      setLista(mios); setSel((v) => v && mios.some((m) => clave(m) === v) ? v : clave(mios.find((m) => clave(m) === lee("kora-ultimo-" + rol)) || mios[0]));
    } catch (e) { setError(errorText(e)); }
  }, [rol]);
  useEffect(() => { carga(); }, [carga]);
  useEffect(() => { const { data } = supabase.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") setTimeout(() => location.replace("/"), 0); }); return () => data.subscription.unsubscribe(); }, []);
  return { lista, yo: lista?.find((m) => clave(m) === sel), elegir: (m) => { recuerda(m); setSel(clave(m)); }, error, carga };
}
export function Espera({ error, carga }) {
  return <main className="center">{error ? <><p role="alert">{error}</p><button className="btn primary" onClick={carga}>Reintentar</button></> : <><div className="spin" /><p className="hint" role="status">Cargando…</p></>}</main>;
}
export function useToast() {
  const [t, setT] = useState("");
  useEffect(() => { if (!t) return; const x = setTimeout(() => setT(""), 4000); return () => clearTimeout(x); }, [t]);
  return [t, setT];
}
