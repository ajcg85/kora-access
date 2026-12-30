"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import useSesion, { Espera, useToast } from "../../components/useSesion";
import useQuieto, { cerrar } from "../../components/useQuieto";
import { rpc, errorText } from "../../lib/supabase";
import { celularMal } from "../../lib/lista";
import { deLista, ingreso, mensual, pesos, situacion, usuarioDe } from "../../lib/precio";
import Icon, { Brand } from "../../components/Icon";
import Sheet from "../../components/Sheet";
import { Seg } from "../../components/NuevoPase";

const ZONAS = [["America/Mexico_City", "Centro (CDMX, Guadalajara, Monterrey)"], ["America/Cancun", "Quintana Roo"], ["America/Mazatlan", "Sinaloa, Nayarit, Baja California Sur"], ["America/Hermosillo", "Sonora"], ["America/Chihuahua", "Chihuahua"], ["America/Tijuana", "Tijuana y Baja California"]];
const norma = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export default function Kora() {
  const s = useSesion("kora"), [lista, setLista] = useState(null), [error, setError] = useState(""), [q, setQ] = useState(""), [hoja, setHoja] = useState(null), [toast, setToast] = useToast(); useQuieto();
  const carga = useCallback(() => rpc("kora_lista").then((x) => { setLista(x); setError(""); }).catch((e) => setError(errorText(e))), []);
  useEffect(() => { if (s.yo) carga(); }, [s.yo, carga]);
  const ve = useMemo(() => (lista || []).filter((f) => norma(`${f.nombre} ${f.contacto || ""} ${f.usuario || ""}`).includes(norma(q.trim()))), [lista, q]);
  if (!s.yo || !lista) return <Espera error={s.error || error} carga={() => { s.carga(); carga(); }} />;
  const cierra = (m) => { setHoja(null); if (m) setToast(m); carga(); }, clientes = lista.filter((f) => f.paga && f.activo), pronto = lista.filter((f) => { const d = situacion(f)[2]; return d !== null && d <= 7; });
  return <main className="lienzo" style={{ paddingBottom: 60 }}><div className="head2"><Brand chica /><button className="link" onClick={cerrar}>Salir</button></div>
    <div className="head2"><h1>Fraccionamientos</h1><button className="btn small primary" onClick={() => setHoja({ t: "nuevo" })}><Icon n="mas" />Nuevo</button></div>
    {error && <p className="note bad" role="alert">{error}</p>}
    <div className="kpis"><div className="card kpi"><small>Ingreso al mes, más IVA</small><span className="num">{pesos(lista.reduce((a, f) => a + ingreso(f), 0))}</span></div><div className="card kpi"><small>Clientes</small><span className="num">{clientes.length}<span className="hint"> de {lista.length}</span></span></div><div className="card kpi"><small>Pruebas por atender</small><span className="num">{pronto.length}</span></div><div className="card kpi"><small>Casas con cuenta</small><span className="num">{lista.reduce((a, f) => a + f.con_cuenta, 0)}</span></div></div>
    {lista.length > 5 && <div className="busca"><input type="search" aria-label="Buscar fraccionamiento" placeholder="Buscar fraccionamiento o contacto" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
    {!ve.length ? <p className="card vacio">{q ? "No hay ninguno con ese nombre." : "Agrega tu primer fraccionamiento."}</p> : <ul className="card rows">{ve.map((f) => { const [t, c] = situacion(f), m = mensual(f); return <li key={f.id}><button className="row" onClick={() => setHoja({ t: "ver", f })}><span className="grow"><b>{f.nombre}</b><small>{f.con_cuenta} de {f.registradas} casas con cuenta · {f.entradas} {f.entradas === 1 ? "entrada" : "entradas"} en 30 días</small></span>{m !== null && <span className="solo-ancho">{pesos(m)}</span>}<span className={"pill " + c}>{t}</span><Icon n="sig" /></button></li>; })}</ul>}
    {hoja?.t === "nuevo" && <Ficha cierra={cierra} />}{hoja?.t === "ver" && <Ficha f={hoja.f} cierra={cierra} />}
    {toast && <p className="toast" role="status"><Icon n="check" />{toast}</p>}</main>;
}

function Ficha({ f, cierra }) {
  const [d, setD] = useState(() => ({ nombre: f?.nombre || "", usuario: f?.usuario || "", contacto: f?.contacto || "", telefono: f?.telefono || "", casas: f?.casas ? String(f.casas) : "", precio: f?.precio ?? "", anual: !!f?.anual, paga: !!f?.paga, prueba_hasta: f?.prueba_hasta || "", notas: f?.notas || "", zona: f?.zona || ZONAS[0][0] })), [propio, setPropio] = useState(false), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [enlace, setEnlace] = useState(""), [paso, setPaso] = useState("");
  const pon = (k) => (e) => { const v = e.target.type === "checkbox" ? e.target.checked : e.target.value; setError(""); setD((x) => ({ ...x, [k]: v, ...(k === "nombre" && !f && !propio ? { usuario: usuarioDe(v) } : {}) })); if (k === "usuario") setPropio(true); };
  const hace = async (fn, fin) => { setOcupado(true); setError(""); try { fin(await fn()); } catch (e) { setError(errorText(e)); } setOcupado(false); }, listo = (t) => setEnlace(`${location.origin}/activar#${t}`);
  const manda = (e) => { e.preventDefault(); if (celularMal(d.telefono)) return setError("El celular debe tener 10 dígitos."); const p = { ...d, casas: +d.casas || 0, precio: String(d.precio) }; f ? hace(() => rpc("kora_guarda", { p_id: f.id, p }), () => cierra("Cambios guardados")) : hace(() => rpc("kora_crea", { p }), listo); };
  if (enlace) { const texto = `Hola${d.contacto ? ", " + d.contacto.split(" ")[0] : ""}. ${d.nombre} ya está en Kora. Activa tu cuenta de administración aquí: ${enlace} Tu usuario es ${d.usuario}. El enlace sirve una vez y vence en 7 días.`, tel = d.telefono.replace(/\D/g, "").slice(-10);
    return <Sheet title="Enlace del administrador" onClose={() => cierra()}><div className="stack"><p>Mándalo solo a quien administra <b>{d.nombre}</b>. Con él crea su contraseña y entra a su panel.</p><dl className="card facts" style={{ padding: "6px 20px" }}><div><dt>Usuario</dt><dd>{d.usuario}</dd></div></dl><a className="btn primary" href={`https://wa.me/${tel ? "52" + tel : ""}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"><Icon n="chat" />Enviar por WhatsApp</a><button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(enlace); setPaso("copiado"); } catch { setError("No se pudo copiar."); } }}><Icon n={paso === "copiado" ? "check" : "copiar"} />{paso === "copiado" ? "Copiado" : "Copiar enlace"}</button>{error && <p className="note bad" role="alert">{error}</p>}</div></Sheet>; }
  if (paso === "pausa") return <Sheet title="Poner en pausa" onClose={() => cierra()} onBack={() => setPaso("")}><div className="stack"><p>En <b>{f.nombre}</b> nadie podrá crear pases nuevos. Los que ya enviaron y la caseta siguen funcionando, para que nadie se quede afuera.</p>{error && <p className="note bad" role="alert">{error}</p>}<button className="btn solid-danger" disabled={ocupado} onClick={() => hace(() => rpc("kora_enciende", { p_id: f.id, p_activo: false }), () => cierra(`${f.nombre} está en pausa`))}>Sí, poner en pausa</button></div></Sheet>;
  const n = +d.casas || 0, lista = n ? deLista(n) : null, m = d.precio !== "" ? +d.precio : lista;
  return <Sheet title={f ? f.nombre : "Nuevo fraccionamiento"} onClose={() => cierra()}><form onSubmit={manda}>
    {f && !f.usuario ? <p className="note aviso">Este fraccionamiento no tiene administrador asignado.</p> : f && <button type="button" className="btn" disabled={ocupado} onClick={() => hace(() => rpc("kora_invita", { p_id: f.id }), listo)}><Icon n="chat" />{f.entro ? "Olvidó su contraseña: nuevo enlace" : "Enviar enlace al administrador"}</button>}
    <div className="card stack"><label>Fraccionamiento<input required minLength={2} maxLength={80} value={d.nombre} onChange={pon("nombre")} placeholder="Bosques del Valle" autoComplete="off" autoCapitalize="words" /></label>
      {f ? <p className="hint">Usuario del administrador: <b>{f.usuario || "sin asignar"}</b></p> : <><label>Usuario del administrador<input required value={d.usuario} onChange={pon("usuario")} pattern="[a-zA-Z][a-zA-Z0-9.\-]{3,39}" title="De 4 a 40 letras, números, puntos o guiones, sin espacios" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label><label>Zona horaria<select value={d.zona} onChange={pon("zona")}>{ZONAS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label></>}</div>
    <div className="card stack"><label>Contacto<input maxLength={80} value={d.contacto} onChange={pon("contacto")} placeholder="Nombre del administrador" autoComplete="off" autoCapitalize="words" /></label><label>Celular<input type="tel" value={d.telefono} onChange={pon("telefono")} placeholder="10 dígitos" autoComplete="off" /></label></div>
    <div className="card stack"><div className="two"><label>Casas o deptos<input type="number" inputMode="numeric" min={0} max={5000} value={d.casas} onChange={pon("casas")} placeholder="40" /></label><label>Precio especial<input type="number" inputMode="numeric" min={0} value={d.precio} onChange={pon("precio")} placeholder={lista ? String(lista) : "Opcional"} /></label></div>
      <Seg nombre="anual" titulo="¿Cómo paga?" v={d.anual ? "a" : "m"} set={(v) => setD({ ...d, anual: v === "a" })} op={[["m", "Cada mes"], ["a", "Anual"]]} />
      <p className="note">{m === null ? (n > 200 ? "Más de 200 casas: escribe el precio que cotizaste." : "Escribe cuántas casas tiene para ver el precio.") : d.anual ? <><b>{pesos(m * 10)} al año</b> más IVA. Paga 10 meses y usa 12.</> : <><b>{pesos(m)} al mes</b> más IVA.</>}</p>
      <label className="switch">Ya es cliente<input type="checkbox" role="switch" checked={d.paga} onChange={pon("paga")} /></label>
      {f && !d.paga && <label>La prueba termina<input type="date" value={d.prueba_hasta} onChange={pon("prueba_hasta")} /></label>}{!f && !d.paga && <p className="hint">Empieza con 30 días de prueba.</p>}</div>
    {f && <div className="card stack"><label>Notas<textarea rows={3} maxLength={1000} value={d.notas} onChange={pon("notas")} /></label></div>}
    {f && (f.activo ? <button type="button" className="btn danger" onClick={() => setPaso("pausa")}>Poner en pausa</button> : <button type="button" className="btn" disabled={ocupado} onClick={() => hace(() => rpc("kora_enciende", { p_id: f.id, p_activo: true }), () => cierra(`${f.nombre} está activo`))}>Reactivar</button>)}
    <div className="pie">{error && <p className="note bad" role="alert">{error}</p>}<button className="btn primary" disabled={ocupado}>{ocupado ? "Guardando…" : f ? "Guardar cambios" : "Crear fraccionamiento"}</button></div>
  </form></Sheet>;
}
