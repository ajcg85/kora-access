"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, correo, errorText, rpc } from "../lib/supabase";
import Icon, { Brand, Marca } from "../components/Icon";
import { RUTA, recuerda, salir } from "../components/useSesion";

const NOMBRE = { residente: "Residente", seguridad: "Caseta", admin: "Administración", kora: "Panel de Kora" };
export default function Entrada() {
  const [estado, setEstado] = useState("cargando"), [opciones, setOpciones] = useState([]), [msg, setMsg] = useState(""), [ocupado, setOcupado] = useState(false), [ver, setVer] = useState(false);
  const ir = (m) => { recuerda(m); location.replace(RUTA[m.rol]); };
  const reparte = async () => {
    const m = await rpc("mi_sesion");
    if (!m.length) { await supabase.auth.signOut({ scope: "local" }); setMsg("Tu cuenta ya no tiene acceso. Habla con tu administración."); return setEstado("entrar"); }
    if (m.length === 1) return ir(m[0]);
    setOpciones(m); setEstado("elegir");
  };
  useEffect(() => { (async () => {
    if (new URLSearchParams(location.search).get("sin")) setMsg("Tu cuenta ya no tiene acceso. Habla con tu administración.");
    const { data } = await supabase.auth.getSession();
    if (!data.session) return setEstado("entrar");
    await reparte();
  })().catch(() => setEstado("entrar")); }, []); // eslint-disable-line
  const entrar = async (e) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setOcupado(true); setMsg("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: correo(f.get("usuario")), password: f.get("clave") });
      if (error) throw error;
      await reparte();
    } catch (x) { setMsg(errorText(x)); setOcupado(false); }
  };
  return <main className="auth"><Marca className="fondo" a="#fff" b="#fff" />
    <div className="say"><Brand /><h1>Tus visitas entran sin hacer fila.</h1><p>Crea un pase, mándalo por WhatsApp y la caseta lo lee en segundos.</p></div>
    {estado === "cargando" ? <div className="card center" style={{ minHeight: 320 }}><div className="spin" /><p className="hint" role="status">Un momento…</p></div>
      : estado === "elegir" ? <div className="card stack"><h2>¿A dónde quieres entrar?</h2><ul className="rows" style={{ padding: 0 }}>{opciones.map((m, i) => <li key={i}><button className="row" onClick={() => ir(m)}><span className="ico"><Icon n={m.rol === "admin" || m.rol === "kora" ? "barras" : m.rol === "seguridad" ? "escudo" : "casa"} /></span><span className="grow"><b>{m.casa?.nombre || NOMBRE[m.rol]}</b><small>{m.fracc.nombre}</small></span><Icon n="sig" /></button></li>)}</ul><button className="link" onClick={salir}>Salir</button></div>
      : <form className="card" onSubmit={entrar}><h2>Entra a tu cuenta</h2>
          <label>Celular o usuario<input name="usuario" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
          <div className="stack" style={{ gap: 2 }}><label>Contraseña<input name="clave" type={ver ? "text" : "password"} required autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label><button type="button" className="link" style={{ justifySelf: "start" }} onClick={() => setVer(!ver)}>{ver ? "Ocultar" : "Ver contraseña"}</button></div>
          {msg && <p className="note bad" role="alert">{msg}</p>}
          <button className="btn primary" disabled={ocupado}>{ocupado ? "Un momento…" : "Entrar"}</button>
          <p className="hint">¿Primera vez u olvidaste tu contraseña? Pide a tu administración tu enlace por WhatsApp.</p>
          <p><Link href="/privacidad">Aviso de privacidad</Link></p></form>}
  </main>;
}
