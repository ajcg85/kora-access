"use client";
import { useEffect, useState } from "react";
import useSesion, { Espera, clave, salir, useToast } from "../../components/useSesion";
import { supabase, rpc, errorText } from "../../lib/supabase";
import ClaveNueva from "../../components/ClaveNueva";
import Icon, { Brand } from "../../components/Icon";
import Resumen from "../../components/admin/Resumen";
import Casas from "../../components/admin/Casas";
import Historial from "../../components/admin/Historial";
import Caseta from "../../components/admin/Caseta";

const TABS = [["resumen", "barras", "Resumen"], ["casas", "casa", "Casas"], ["historial", "reloj", "Historial"], ["caseta", "escudo", "Caseta"], ["ajustes", "ajustes", "Ajustes"]], QUIETO = 20 * 60000;
export default function Admin() {
  const s = useSesion("admin"), [tab, setTab] = useState("resumen"), [toast, setToast] = useToast();
  // El panel tiene datos de todos: se cierra tras 20 minutos sin uso.
  useEffect(() => { let u = Date.now(); try { const g = +localStorage.getItem("kora-admin-uso"); if (g && u - g > QUIETO) { localStorage.removeItem("kora-admin-uso"); salir(); return; } } catch {}
    const toca = () => { if (Date.now() - u > 3000) { u = Date.now(); localStorage.setItem("kora-admin-uso", u); } }; localStorage.setItem("kora-admin-uso", u);
    const mira = () => { if (Date.now() - Math.max(u, +localStorage.getItem("kora-admin-uso") || 0) > QUIETO) { localStorage.removeItem("kora-admin-uso"); salir(); } }, t = setInterval(mira, 15000), ev = ["pointerdown", "keydown", "scroll", "touchstart"]; ev.forEach((e) => addEventListener(e, toca, { passive: true, capture: true })); document.addEventListener("visibilitychange", mira);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", mira); ev.forEach((e) => removeEventListener(e, toca, { capture: true })); }; }, []);
  if (!s.yo) return <Espera error={s.error} carga={s.carga} />;
  const fracc = s.yo.fracc, ir = (k) => { setTab(k); scrollTo(0, 0); }, nav = TABS.map(([k, i, t]) => <button key={k} aria-current={tab === k ? "page" : undefined} onClick={() => ir(k)}><Icon n={i} />{t}</button>);
  return <div className="admin"><aside className="lado"><Brand chica /><nav aria-label="Secciones">{nav}</nav><div className="fin"><small>{fracc.nombre}</small><button className="link" onClick={salirAdmin}>Salir</button></div></aside>
    <main className="lienzo" key={fracc.id}>
      {tab === "resumen" && <Resumen fracc={fracc} ir={ir} />}{tab === "casas" && <Casas fracc={fracc} aviso={setToast} />}{tab === "historial" && <Historial fracc={fracc} />}{tab === "caseta" && <Caseta fracc={fracc} aviso={setToast} />}{tab === "ajustes" && <Ajustes s={s} aviso={setToast} />}
    </main><div className="dock"><nav className="tabs" aria-label="Secciones">{nav}</nav></div>{toast && <p className="toast" role="status"><Icon n="check" />{toast}</p>}</div>;
}
const salirAdmin = () => { localStorage.removeItem("kora-admin-uso"); salir(); };

function Ajustes({ s, aviso }) {
  const { yo, lista, elegir, carga } = s, f = yo.fracc, [nombre, setNombre] = useState(f.nombre), [manual, setManual] = useState(f.registro_manual), [error, setError] = useState(""), [actual, setActual] = useState(""), [nueva, setNueva] = useState(""), [mal, setMal] = useState("");
  const guarda = async (m = manual) => { setError(""); try { await rpc("guardar_ajustes", { p_fracc: f.id, p_nombre: nombre, p_manual: m }); await carga(); aviso("Guardado"); } catch (e) { setError(errorText(e)); setManual(f.registro_manual); } };
  const clavea = async (e) => { e.preventDefault(); setMal(""); try { const { data } = await supabase.auth.getUser(), r = await supabase.auth.signInWithPassword({ email: data.user.email, password: actual }); if (r.error) throw r.error; const u = await supabase.auth.updateUser({ password: nueva, current_password: actual }); if (u.error) throw u.error; setActual(""); setNueva(""); aviso("Contraseña cambiada"); } catch (x) { setMal(x?.code === "invalid_credentials" ? "Tu contraseña actual no es correcta." : errorText(x)); } };
  return <><h1>Ajustes</h1><div className="grid2"><section><h2>Fraccionamiento</h2><form className="card" onSubmit={(e) => { e.preventDefault(); guarda(); }}><label>Nombre<input required minLength={2} maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>{nombre !== f.nombre && <button className="btn primary">Guardar nombre</button>}<label className="switch">Permitir entrar sin pase<input type="checkbox" role="switch" checked={manual} onChange={(e) => { setManual(e.target.checked); guarda(e.target.checked); }} /></label><p className="hint">El guardia llama a la casa y anota a la visita. Si lo apagas, solo se entra con QR o código.</p>{error && <p className="note bad" role="alert">{error}</p>}</form>
      {lista.length > 1 && <ul className="card rows">{lista.map((m) => <li key={clave(m)}><button className="row" onClick={() => elegir(m)}><span className="grow"><b>{m.fracc.nombre}</b></span>{m === yo && <span className="pill ok">Viendo</span>}</button></li>)}</ul>}</section>
    <section><h2>Tu cuenta</h2><form className="card" onSubmit={clavea}><label>Contraseña actual<input type="password" required autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} /></label><ClaveNueva value={nueva} onChange={setNueva} rol="admin" />{mal && <p className="note bad" role="alert">{mal}</p>}<button className="btn">Cambiar contraseña</button></form><a className="btn" href="/privacidad">Aviso de privacidad</a><button className="btn danger" onClick={salirAdmin}>Salir</button></section></div></>;
}
