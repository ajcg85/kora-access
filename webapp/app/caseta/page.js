"use client";
import { useEffect, useState } from "react";
import { supabase, servidor, errorText } from "../../lib/supabase";
import { Brand, Marca } from "../../components/Icon";

// Lo abre el dispositivo de la caseta, una sola vez. Sin usuario ni contrasena: despues cada guardia usa su PIN.
export default function Conectar() {
  const [inv, setInv] = useState(null), [token, setToken] = useState(""), [mal, setMal] = useState(""), [ocupado, setOcupado] = useState(false);
  const busca = () => { const t = location.hash.slice(1); if (!t) return location.replace("/seguridad"); setToken(t); setMal(""); servidor({ accion: "invitacion", token: t }).then((x) => (x.rol === "seguridad" ? setInv(x) : location.replace("/activar#" + t))).catch(async (e) => {
    // Si ya esta conectado, abrir otra vez el mismo enlace solo lleva a la caseta.
    const { data } = await supabase.auth.getSession().catch(() => ({})); if (data?.session && localStorage.getItem("kora-caseta")) return location.replace("/seguridad"); setMal(errorText(e)); }); };
  useEffect(busca, []);
  const conecta = async () => { setOcupado(true); setMal(""); try { const { hash } = await servidor({ accion: "conecta", token }); const { error } = await supabase.auth.verifyOtp({ token_hash: hash, type: "magiclink" }); if (error) throw error; location.replace("/seguridad"); } catch (e) { setMal(errorText(e)); setOcupado(false); } };
  return <main className="auth"><Marca className="fondo" a="#fff" b="#fff" />
    <div className="say"><Brand /><h1>{inv ? `Caseta de ${inv.fracc}.` : "Conecta la caseta."}</h1><p>Solo se hace una vez en cada tableta o teléfono.</p></div>
    <div className="card stack">{!inv && !mal ? <div className="center" style={{ minHeight: 200 }}><div className="spin" /><p className="hint" role="status">Revisando tu enlace…</p></div> : <><h2>{inv ? "¿Es el dispositivo de la caseta?" : "No pudimos abrir el enlace"}</h2>{mal && <p className="note bad" role="alert">{mal}</p>}{inv ? <><button className="btn primary" disabled={ocupado} onClick={conecta}>{ocupado ? "Conectando…" : "Sí, conectar"}</button><p className="hint">Después, cada guardia elige su nombre y usa su PIN.</p></> : <button className="btn" onClick={busca}>Reintentar</button>}</>}</div>
  </main>;
}
