"use client";
import { useMemo, useState } from "react";
import { servidor, errorText } from "../lib/supabase";
import { aHora, aMin, enZona, masDias, mayus, partes, vigencia } from "../lib/tiempo";
import Sheet from "./Sheet";

const TITULO = { visita: "Pase de visita", proveedor: "Pase de proveedor", personal: "Personal de casa" };
export const Seg = ({ nombre, titulo, op, v, set }) => <fieldset><legend>{titulo}</legend><div className="seg" role="radiogroup" aria-label={titulo}>{op.map(([k, t]) => <label key={k}><input type="radio" name={nombre} checked={v === k} onChange={() => set(k)} /><span>{t}</span></label>)}</div></fieldset>;

export default function NuevoPase({ tipo, base, casa, zona, onClose, onListo }) {
  const hoy = useMemo(() => partes(new Date(), zona), [zona]);
  const [f, setF] = useState(() => ({ nombre: base?.nombre || "", empresa: base?.empresa || "", placas: base?.placas || "", auto: !!base?.placas, guardar: false, cuando: "hoy", fecha: masDias(hoy.ymd, 2), dura: hoy.min >= 1200 ? "horas" : tipo === "proveedor" ? "dia" : "horas",
    ini: aHora(base?.h_ini ?? (tipo === "personal" ? 480 : Math.min(1410, Math.ceil(hoy.min / 30) * 30))), fin: aHora(base?.h_fin ?? (tipo === "personal" ? 1080 : Math.min(1439, Math.ceil(hoy.min / 30) * 30 + 180))), dias: base?.dias || [1, 2, 3, 4, 5] }));
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  const pon = (k) => (v) => { setError(""); setF((x) => ({ ...x, [k]: v?.target ? (v.target.type === "checkbox" ? v.target.checked : v.target.value) : v })); };

  const horas = [...(f.cuando === "hoy" ? [["horas", "4 horas"]] : []), ["dia", "Todo el día"], ...(tipo === "visita" ? [["dos", "2 días"]] : []), ["elegir", "Elegir hora"]];
  const dura = horas.some(([k]) => k === f.dura) ? f.dura : "dia";
  const tiempo = useMemo(() => {
    const ahora = new Date(), d = f.cuando === "hoy" ? hoy.ymd : f.cuando === "manana" ? masDias(hoy.ymd, 1) : f.fecha;
    if (tipo === "personal") return { desde: ahora, hasta: enZona(masDias(hoy.ymd, 6), 1439, zona), dias: f.dias, h_ini: aMin(f.ini), h_fin: aMin(f.fin) };
    if (!d) return null;
    if (dura === "horas") return { desde: ahora, hasta: new Date(+ahora + 4 * 3600e3) };
    if (dura === "elegir") { const a = aMin(f.ini), b = aMin(f.fin); return { desde: new Date(Math.max(enZona(d, a, zona), f.cuando === "hoy" ? ahora : 0)), hasta: enZona(b <= a ? masDias(d, 1) : d, b, zona) }; }
    return { desde: f.cuando === "hoy" ? ahora : enZona(d, 0, zona), hasta: enZona(dura === "dos" ? masDias(d, 1) : d, 1439, zona) };
  }, [f.cuando, f.fecha, f.ini, f.fin, f.dias, dura, tipo, zona, hoy]);
  const mal = !tiempo || Number.isNaN(+tiempo.hasta) ? "Elige el día." : tipo === "personal" ? (!f.dias.length ? "Elige al menos un día." : tiempo.h_ini >= tiempo.h_fin ? "La hora de salida debe ser después de la de entrada." : "") : +tiempo.hasta <= Date.now() ? "Ese horario ya pasó." : "";

  const crear = async (e) => {
    e.preventDefault(); if (mal) return setError(mal); setOcupado(true); setError("");
    try {
      const p = await servidor({ accion: "pase", pase: { casa_id: casa.id, tipo, nombre: f.nombre, empresa: tipo === "proveedor" ? f.empresa : null, placas: f.auto ? f.placas : null, ...tiempo, frecuente: tipo === "personal" || f.guardar } });
      onListo(p);
    } catch (x) { setError(errorText(x)); setOcupado(false); }
  };
  return <Sheet title={TITULO[tipo]} onClose={onClose}><form onSubmit={crear}>
    <div className="card stack">
      <label>Nombre completo<input required minLength={3} maxLength={80} value={f.nombre} onChange={pon("nombre")} autoComplete="off" autoCapitalize="words" placeholder={tipo === "visita" ? "Mariana López" : "Roberto Sánchez"} /></label>
      {tipo === "proveedor" && <label>Empresa<input required maxLength={60} value={f.empresa} onChange={pon("empresa")} autoComplete="off" autoCapitalize="words" placeholder="Gas del Valle" /></label>}
      {tipo !== "personal" && <><label className="switch">Llega en auto<input type="checkbox" role="switch" checked={f.auto} onChange={pon("auto")} /></label>
      {f.auto && <label>Placas<input value={f.placas} onChange={pon("placas")} maxLength={10} autoCapitalize="characters" autoComplete="off" autoCorrect="off" placeholder="ABC123D" /></label>}</>}
      {tipo !== "personal" && !base && <label className="switch">Guardar para la próxima<input type="checkbox" role="switch" checked={f.guardar} onChange={pon("guardar")} /></label>}
    </div>
    <div className="card stack">
      {tipo === "personal" ? <><fieldset><legend>¿Qué días viene?</legend><div className="dias">{[[1, "L", "lunes"], [2, "M", "martes"], [3, "M", "miércoles"], [4, "J", "jueves"], [5, "V", "viernes"], [6, "S", "sábado"], [0, "D", "domingo"]].map(([n, l, t]) => <label key={n}><input type="checkbox" aria-label={t} checked={f.dias.includes(n)} onChange={() => pon("dias")(f.dias.includes(n) ? f.dias.filter((x) => x !== n) : [...f.dias, n].sort())} /><span aria-hidden="true">{l}</span></label>)}</div></fieldset>
        <div className="two"><label>Entrada<input type="time" required value={f.ini} onChange={pon("ini")} /></label><label>Salida<input type="time" required value={f.fin} onChange={pon("fin")} /></label></div></>
      : <><Seg nombre="cuando" titulo="¿Qué día llega?" v={f.cuando} set={pon("cuando")} op={[["hoy", "Hoy"], ["manana", "Mañana"], ["otro", "Otro día"]]} />
        {f.cuando === "otro" && <label>Fecha<input type="date" required min={hoy.ymd} max={masDias(hoy.ymd, 29)} value={f.fecha} onChange={pon("fecha")} /></label>}
        <Seg nombre="dura" titulo="¿Cuánto tiempo puede entrar?" v={dura} set={pon("dura")} op={horas} />
        {dura === "elegir" && <div className="two"><label>Desde<input type="time" required value={f.ini} onChange={pon("ini")} /></label><label>Hasta<input type="time" required value={f.fin} onChange={pon("fin")} /></label></div>}</>}
    </div>
    <div className="pie"><p className={error ? "note bad" : "note"} role={error ? "alert" : undefined} aria-live="polite">{error ? mayus(error) : mal || <><b>Podrá entrar</b> {vigencia({ ...tiempo, dias: tipo === "personal" ? f.dias : null }, zona)}.</>}</p>
      <button className="btn primary" disabled={ocupado}>{ocupado ? "Creando…" : "Crear pase"}</button></div>
  </form></Sheet>;
}
