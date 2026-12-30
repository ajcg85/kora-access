"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase, errorText } from "../../lib/supabase";
import { MOTIVOS, TIPO } from "../../lib/pase";
import { dia, enZona, hora, masDias, mayus, partes } from "../../lib/tiempo";
import { csv } from "../../lib/lista";
import { todas } from "./Casas";
import Icon from "../Icon";

const PAG = 50, QUE = { entrada: ["Entró", "ok"], salida: ["Salió", ""], rechazado: ["No pasó", "bad"] }, COMO = { qr: "QR", folio: "Código", manual: "Sin pase" };
export default function Historial({ fracc }) {
  const z = fracc.zona, hoy = partes(new Date(), z).ymd, [f, setF] = useState({ q: "", que: "", desde: masDias(hoy, -6), hasta: hoy }), [filas, setFilas] = useState(null), [mas, setMas] = useState(false), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  const arma = useCallback((t) => {
    let q = t.select("id,ocurrio_at,resultado,motivo,metodo,tipo,nombre,empresa,placas,guardia,casas(nombre)").eq("fracc_id", fracc.id).order("ocurrio_at", { ascending: false }).order("id");
    if (f.que) q = q.eq("resultado", f.que); if (f.desde) q = q.gte("ocurrio_at", enZona(f.desde, 0, z).toISOString()); if (f.hasta) q = q.lt("ocurrio_at", enZona(masDias(f.hasta, 1), 0, z).toISOString());
    const t2 = f.q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/-/g, " ").replace(/[^a-z0-9 ]/g, "").replace(/ +/g, " ").trim(); if (t2) q = q.or(`busca.ilike.*${t2}*,placas.ilike.*${t2.replace(/ /g, "")}*`);
    return q;
  }, [fracc.id, f, z]);
  const pide = useCallback(async (n) => { const { data, error: e } = await arma(supabase.from("accesos")).range(n, n + PAG); if (e) throw e; setMas(data.length > PAG); return data.slice(0, PAG); }, [arma]);
  useEffect(() => { let vivo = true; const t = setTimeout(() => pide(0).then((x) => { if (vivo) { setFilas(x); setError(""); } }).catch((e) => vivo && setError(errorText(e))), 250); return () => { vivo = false; clearTimeout(t); }; }, [pide]);
  const bajar = async () => { setOcupado(true); try {
    const x = await todas("accesos", arma), a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv([["Fecha", "Hora", "Resultado", "Motivo", "Nombre", "Tipo", "Empresa", "Placas", "Casa", "Cómo", "Guardia"], ...x.map((r) => [partes(new Date(r.ocurrio_at), z).ymd, hora(r.ocurrio_at, z), QUE[r.resultado][0], r.resultado === "rechazado" ? (MOTIVOS[r.motivo] || MOTIVOS.guardia)[1] : "", r.nombre, TIPO[r.tipo] || "", r.empresa, r.placas, r.casas?.nombre, COMO[r.metodo], r.guardia])])], { type: "text/csv" }));
    a.download = `accesos-${f.desde}-a-${f.hasta}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) { setError(errorText(e)); } setOcupado(false); };
  const pon = (k) => (e) => setF({ ...f, [k]: e.target.value }), Que = ({ r }) => <span className={"pill " + QUE[r.resultado][1]}>{QUE[r.resultado][0]}</span>, detalle = (r) => r.resultado === "rechazado" ? (MOTIVOS[r.motivo] || MOTIVOS.guardia)[1] : r.empresa || TIPO[r.tipo] || "";
  return <><div className="head2"><h1>Historial</h1><button className="btn small" disabled={!filas?.length || ocupado} onClick={bajar}><Icon n="bajar" />{ocupado ? "Preparando…" : "Descargar"}</button></div>
    <div className="busca"><input type="search" aria-label="Buscar" placeholder="Nombre, empresa, placas o guardia" value={f.q} onChange={pon("q")} /><select aria-label="Resultado" value={f.que} onChange={pon("que")}><option value="">Todo</option><option value="entrada">Entradas</option><option value="salida">Salidas</option><option value="rechazado">No pasaron</option></select></div>
    <div className="two" style={{ maxWidth: 420 }}><label>Desde<input type="date" value={f.desde} max={f.hasta} onChange={pon("desde")} style={{ background: "var(--card)" }} /></label><label>Hasta<input type="date" value={f.hasta} max={hoy} onChange={pon("hasta")} style={{ background: "var(--card)" }} /></label></div>
    {error && <p className="note bad" role="alert">{error}</p>}
    {!filas ? !error && <div className="center"><div className="spin" /></div> : !filas.length ? <p className="card vacio">No hay registros con estos filtros.</p> : <>
      <table className="card tabla solo-ancho" style={{ padding: 0 }}><thead><tr><th>Cuándo</th><th>Quién</th><th>Casa</th><th>Placas</th><th>Resultado</th><th>Guardia</th></tr></thead><tbody>{filas.map((r) => <tr key={r.id}><td>{mayus(dia(r.ocurrio_at, z))}<small>{hora(r.ocurrio_at, z)}</small></td><td>{r.nombre || "Sin nombre"}<small>{detalle(r)}</small></td><td>{r.casas?.nombre || "Sin casa"}</td><td>{r.placas || ""}</td><td><Que r={r} /><small>{COMO[r.metodo]}</small></td><td>{r.guardia || ""}</td></tr>)}</tbody></table>
      <ul className="card rows solo-angosto">{filas.map((r) => <li key={r.id} className="row"><span className="grow"><b>{r.nombre || "Sin nombre"}</b><small>{[r.casas?.nombre, detalle(r), r.placas].filter(Boolean).join(" · ")}</small><small>{mayus(dia(r.ocurrio_at, z))} {hora(r.ocurrio_at, z)}</small></span><Que r={r} /></li>)}</ul>
      {mas && <button className="btn" onClick={() => pide(filas.length).then((x) => setFilas([...filas, ...x])).catch((e) => setError(errorText(e)))}>Ver más</button>}</>}
  </>;
}
