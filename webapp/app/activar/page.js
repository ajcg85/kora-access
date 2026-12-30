"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, servidor, correo, errorText } from "../../lib/supabase";
import ClaveNueva from "../../components/ClaveNueva";
import { Brand, Marca } from "../../components/Icon";

export default function Activar() {
  const [inv, setInv] = useState(null), [token, setToken] = useState(""), [clave, setClave] = useState(""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [muerto, setMuerto] = useState("");
  const busca = () => { const t = location.hash.slice(1); setToken(t); setMuerto(""); servidor({ accion: "invitacion", token: t }).then((x) => (x.rol === "seguridad" ? location.replace("/caseta#" + t) : setInv(x))).catch((e) => setMuerto(errorText(e))); };
  useEffect(busca, []);
  const enviar = async (e) => {
    e.preventDefault(); setOcupado(true); setError("");
    try {
      const { usuario } = await servidor({ accion: "activar", token, password: clave });
      const { error: x } = await supabase.auth.signInWithPassword({ email: correo(usuario), password: clave });
      location.replace(x ? "/" : inv.rol === "kora" ? "/kora" : inv.rol === "admin" ? "/admin" : "/residente");
    } catch (x) { setError(errorText(x)); setOcupado(false); }
  };
  const tel = inv && /^\d{10}$/.test(inv.usuario) ? inv.usuario.replace(/(\d{2})(\d{4})(\d{4})/, "$1 $2 $3") : inv?.usuario;
  return <main className="auth"><Marca className="fondo" a="#fff" b="#fff" />
    <div className="say"><Brand /><h1>{inv ? `Te damos la bienvenida a ${inv.fracc}.` : "Activa tu cuenta."}</h1>{inv && <p>{inv.rol === "kora" ? "Desde aquí vas a dar de alta a tus fraccionamientos." : inv.rol === "admin" ? "Desde aquí vas a administrar los accesos." : `Vas a poder crear pases para las visitas de ${inv.casa}.`}</p>}</div>
    {muerto ? <div className="card stack"><h2>No pudimos abrir el enlace</h2><p>{muerto}</p><button className="btn" onClick={busca}>Reintentar</button><Link className="btn primary" href="/">Ir a la entrada</Link></div>
      : !inv ? <div className="card center" style={{ minHeight: 300 }}><div className="spin" /><p className="hint" role="status">Revisando tu enlace…</p></div>
      : <form className="card" onSubmit={enviar}><h2>{inv.ajena ? "Ya tienes cuenta" : inv.existe ? "Cambia tu contraseña" : "Crea tu contraseña"}</h2>
          <label>{inv.rol === "residente" ? "Tu usuario es tu celular" : "Tu usuario"}<input value={tel} readOnly autoComplete="username" /></label>
          {inv.ajena ? <label>Escribe tu contraseña de Kora para agregar {inv.casa || inv.fracc}<input type="password" required autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} /></label> : <ClaveNueva value={clave} onChange={setClave} rol={inv.rol} />}
          {error && <p className="note bad" role="alert">{error}</p>}
          <button className="btn primary" disabled={ocupado}>{ocupado ? "Un momento…" : inv.existe && !inv.ajena ? "Guardar y entrar" : "Activar y entrar"}</button>
          <p className="hint">Al continuar aceptas el <Link href="/privacidad">aviso de privacidad</Link>.</p></form>}
  </main>;
}
