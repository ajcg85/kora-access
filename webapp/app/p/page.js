"use client";
import { useEffect, useState } from "react";
import { rpc } from "../../lib/supabase";
import { mayus, vigencia, vigenciaFija } from "../../lib/tiempo";
import { estado } from "../../lib/pase";
import { Brand } from "../../components/Icon";
import QR, { guardarImagen } from "../../components/QR";

// Lo que abre la visita desde WhatsApp. No necesita cuenta ni app.
export default function Visita() {
  const [p, setP] = useState(undefined);
  const busca = async () => {
    const e = location.pathname.split("/")[2] || "", k = "kora-pase-" + e;
    setP(undefined);
    try { const r = await rpc("ver_pase", { p_enlace: e }); setP(r); try { r ? localStorage.setItem(k, JSON.stringify(r)) : localStorage.removeItem(k); } catch {} }
    catch { try { setP(JSON.parse(localStorage.getItem(k)) || "error"); } catch { setP("error"); } }
  };
  useEffect(() => { busca(); }, []); // eslint-disable-line
  if (p === undefined) return <main className="center"><div className="spin" /><p className="hint" role="status">Abriendo tu pase…</p></main>;
  if (!p || p === "error") return <main className="center"><Brand /><h1>{p ? "No hay conexión" : "Este pase ya no existe"}</h1><p className="hint">{p ? "Revisa tu internet e intenta de nuevo." : "Pide uno nuevo a la persona que te invitó."}</p>{p && <button className="btn primary" onClick={busca}>Reintentar</button>}</main>;
  const [t, c] = estado({ ...p, cancelado_at: p.cancelado }), vivo = c === "ok" || c === "aviso";
  return <main className="shell" style={{ paddingBottom: 40 }}><div className="hola" style={{ textAlign: "center" }}><p>{p.fracc}</p><h1>{p.casa}</h1></div><div className="pase">
    <QR texto={p.codigo} no={!vivo} />
    <div className="stack junto" style={{ gap: 4 }}><h3>{p.nombre}</h3>{p.empresa && <p>{p.empresa}</p>}</div>
    <p className={vivo ? "note" : "note bad"}>{vivo ? <><b>Puedes entrar</b> {vigencia(p, p.zona)}.</> : t === "Cancelado" ? "Este pase fue cancelado. Habla con la persona que te invitó." : "Este pase ya terminó. Pide uno nuevo."}</p>
    {vivo && <><p>Muestra este código en la caseta.</p><p className="folio">{p.folio}</p><button className="btn" onClick={() => guardarImagen(p, [p.nombre, `${p.fracc}, ${p.casa}`, mayus(vigenciaFija(p, p.zona))])}>Guardar imagen</button></>}
  </div></main>;
}
