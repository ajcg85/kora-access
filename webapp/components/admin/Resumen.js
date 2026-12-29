"use client";
import { useCallback, useEffect, useState } from "react";
import { rpc, errorText } from "../../lib/supabase";
import { MOTIVOS, TIPO } from "../../lib/pase";
import { horaMin } from "../../lib/tiempo";
import Icon from "../Icon";
import { Seg } from "../NuevoPase";

const Barras = ({ v, ejes, dice, titulo }) => { const m = Math.max(1, ...v); return <div><div className="barras" role="img" aria-label={titulo}>{v.map((n, i) => <i key={i} style={{ height: `${n ? Math.max(3, (n / m) * 100) : 0}%` }} title={dice(i, n)} />)}</div><div className="ejes" aria-hidden="true">{ejes.map((x) => <span key={x}>{x}</span>)}</div></div>; };
const Lista = ({ filas, vacio }) => { const m = Math.max(1, ...filas.map((x) => x.n)); return filas.length ? <ul className="lista-b">{filas.map((x) => <li key={x.k}><div><span>{x.k}</span><b>{x.n}</b></div><div className="t"><i style={{ width: `${(x.n / m) * 100}%` }} /></div></li>)}</ul> : <p className="hint">{vacio}</p>; };
const fecha = (d) => new Date(d + "T12:00:00").toLocaleDateString("es-MX", { day: "numeric", month: "short" });

export default function Resumen({ fracc, ir }) {
  const [dias, setDias] = useState("30"), [d, setD] = useState(null), [error, setError] = useState("");
  const carga = useCallback(() => rpc("resumen", { p_fracc: fracc.id, p_dias: +dias }).then((x) => { setD(x); setError(""); }).catch((e) => setError(errorText(e))), [fracc.id, dias]);
  useEffect(() => { carga(); const t = setInterval(() => document.visibilityState === "visible" && carga(), 60000); return () => clearInterval(t); }, [carga]);
  if (!d) return error ? <div className="center"><p role="alert">{error}</p><button className="btn primary" onClick={carga}>Reintentar</button></div> : <div className="center"><div className="spin" /></div>;
  const total = d.entradas + d.rechazos, pico = d.por_hora.indexOf(Math.max(...d.por_hora)), pct = total ? Math.round((d.entradas / total) * 100) : 0;
  const frases = d.entradas ? [`La hora con más entradas es de ${horaMin(pico * 60)} a ${horaMin((pico + 1) * 60)}.`, d.sin_qr / d.entradas >= .25 && `${Math.round((d.sin_qr / d.entradas) * 100)}% entró sin pase. Recuerda a los residentes crear el suyo para no hacer fila.`, d.noche > 0 && `${d.noche} ${d.noche === 1 ? "entrada fue" : "entradas fueron"} entre las 12 y las 6 de la mañana.`].filter(Boolean) : [];
  return <><div className="head2"><h1>{fracc.nombre}</h1><button className="btn small noprint" onClick={() => print()}><Icon n="imprimir" />Reporte en PDF</button></div>
    {error && <p className="note bad" role="alert">{error}</p>}
    {!d.casas.total && <div className="card stack"><h2>Empieza por aquí</h2><p>Agrega las casas de tu fraccionamiento. Puedes pegar la lista completa desde Excel.</p><button className="btn primary" onClick={() => ir("casas")}>Agregar casas</button></div>}
    <div className="kpis"><div className="card kpi"><small>Entradas hoy</small><span className="num">{d.hoy.entradas}</span></div><div className="card kpi"><small>Rechazos hoy</small><span className="num">{d.hoy.rechazos}</span></div><div className="card kpi"><small>Pases vigentes</small><span className="num">{d.vigentes}</span></div><div className="card kpi"><small>Casas con cuenta</small><span className="num">{d.casas.con_cuenta}<span className="hint"> de {d.casas.total}</span></span></div></div>
    <div className="noprint" style={{ maxWidth: 420 }}><Seg nombre="dias" titulo="Periodo" v={dias} set={setDias} op={[["7", "7 días"], ["30", "30 días"], ["90", "90 días"]]} /></div>
    {!total ? <p className="card vacio">Cuando la caseta registre entradas, aquí verás horas pico, rechazos y más.</p> : <>
      <div className="card stack"><h2>{d.entradas} entradas en {dias} días</h2><p>{pct}% de quienes llegaron pudo pasar. {frases.join(" ")}</p></div>
      <div className="grid2">
        <section className="card"><h3>Entradas por día</h3><Barras titulo={`Entradas por día, ${d.entradas} en total`} v={d.por_dia.map((x) => x.n)} ejes={[fecha(d.por_dia[0].dia), fecha(d.por_dia.at(-1).dia)]} dice={(i, n) => `${fecha(d.por_dia[i].dia)}: ${n}`} /></section>
        <section className="card"><h3>Entradas por hora</h3><Barras titulo={`Entradas por hora, más a las ${horaMin(pico * 60)}`} v={d.por_hora} ejes={["12 am", "6 am", "12 pm", "6 pm", "11 pm"]} dice={(i, n) => `${horaMin(i * 60)}: ${n}`} /></section>
        <section className="card"><h3>Por qué no pasaron</h3><Lista vacio="Nadie ha sido rechazado." filas={d.motivos.map((x) => ({ k: (MOTIVOS[x.k] || MOTIVOS.guardia)[1], n: x.n }))} /></section>
        <section className="card"><h3>Quién entra</h3><Lista vacio="" filas={Object.entries(d.tipos).map(([k, n]) => ({ k: TIPO[k] || "Visita", n })).sort((a, b) => b.n - a.n)} /></section>
        <section className="card"><h3>Empresas más frecuentes</h3><Lista vacio="Todavía no entran proveedores." filas={d.empresas} /></section>
        <section className="card"><h3>Casas con más entradas</h3><Lista vacio="" filas={d.top_casas} /></section>
      </div></>}
  </>;
}
