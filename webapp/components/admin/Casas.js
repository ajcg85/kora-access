"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, rpc, errorText } from "../../lib/supabase";
import { celularMal, leerLista } from "../../lib/lista";
import Icon from "../Icon";
import Sheet from "../Sheet";

const situacion = (c) => !c.activo ? ["En pausa", "bad"] : c.cuenta_at ? ["Con cuenta", "ok"] : c.invitada_at ? ["Invitada", "aviso"] : c.telefono ? ["Sin invitar", ""] : ["Falta celular", ""];
const norma = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export async function todas(tabla, arma) { const r = []; for (;;) { const { data, error } = await arma(supabase.from(tabla)).range(r.length, r.length + 999); if (error) throw error; r.push(...data); if (data.length < 1000) return r; } }

export default function Casas({ fracc, aviso }) {
  const [casas, setCasas] = useState(null), [q, setQ] = useState(""), [filtro, setFiltro] = useState(""), [error, setError] = useState(""), [hoja, setHoja] = useState(null), [moviendo, setMoviendo] = useState(null);
  const carga = useCallback(() => todas("casas", (t) => t.select("*").eq("fracc_id", fracc.id).is("baja_at", null).order("nombre").order("id")).then((x) => { setCasas(x.sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }))); setError(""); }).catch((e) => setError(errorText(e))), [fracc.id]);
  useEffect(() => { carga(); }, [carga]);
  const ve = useMemo(() => (casas || []).filter((c) => norma(`${c.nombre} ${c.residente} ${c.telefono || ""}`).includes(norma(q.trim())) && (!filtro || situacion(c)[0] === filtro)), [casas, q, filtro]);
  const mover = async (c) => { setMoviendo(c.id); try { await rpc("encender_casa", { p_id: c.id, p_activo: !c.activo }); aviso(c.activo ? `${c.nombre} ya no puede crear pases` : `${c.nombre} ya puede crear pases`); await carga(); } catch (e) { setError(errorText(e)); } setMoviendo(null); };
  const cierra = (m) => { setHoja(null); if (m) aviso(m); carga(); };
  return <><div className="head2"><h1>Casas</h1><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button className="btn small" onClick={() => setHoja({ t: "lista" })}>Pegar lista</button><button className="btn small primary" onClick={() => setHoja({ t: "casa" })}><Icon n="mas" />Agregar casa</button></div></div>
    {error && <p className="note bad" role="alert">{error}</p>}
    {!casas ? <div className="center"><div className="spin" /></div> : !casas.length ? <p className="card vacio">Agrega una casa, o pega la lista completa desde Excel.</p> : <>
      <div className="busca"><input type="search" aria-label="Buscar casa" placeholder="Buscar casa, nombre o celular" value={q} onChange={(e) => setQ(e.target.value)} /><select aria-label="Filtrar" value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Todas ({casas.length})</option>{["Con cuenta", "Invitada", "Sin invitar", "Falta celular", "En pausa"].map((x) => <option key={x} value={x}>{x} ({casas.filter((c) => situacion(c)[0] === x).length})</option>)}</select></div>
      <p className="hint">Apaga el interruptor para pausar a una casa: deja de crear pases, y los que ya envió siguen funcionando.</p>
      {ve.length ? <ul className="card rows">{ve.map((c) => { const [t, k] = situacion(c); return <li key={c.id} className="casa"><button className="row" onClick={() => setHoja({ t: "casa", c })}><span className="grow"><b>{c.nombre}</b><small>{c.residente || "Sin residente"}</small></span><span className={"pill " + k}>{t}</span></button><label className="switch"><span className="sr">{c.nombre} puede crear pases</span><input type="checkbox" role="switch" checked={c.activo} disabled={moviendo === c.id} onChange={() => mover(c)} /></label></li>; })}</ul> : <p className="card vacio">No hay casas con esa búsqueda.</p>}</>}
    {hoja?.t === "casa" && <Casa c={hoja.c} fracc={fracc} cierra={cierra} />}
    {hoja?.t === "lista" && <Pegar existentes={casas.map((c) => c.nombre)} fracc={fracc} cierra={cierra} />}
  </>;
}

function Casa({ c, fracc, cierra }) {
  const [f, setF] = useState({ nombre: c?.nombre || "", residente: c?.residente || "", telefono: c?.telefono || "" }), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [paso, setPaso] = useState(""), [enlace, setEnlace] = useState("");
  const hace = async (fn, fin) => { setOcupado(true); setError(""); try { const r = await fn(); fin(r); } catch (e) { setError(errorText(e)); } setOcupado(false); };
  const cambioTel = c?.cuenta_at && f.telefono.replace(/\D/g, "").slice(-10) !== c.telefono, igual = c && f.nombre === c.nombre && f.residente === c.residente && f.telefono === (c.telefono || "");
  const pon = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const invita = () => hace(() => rpc("invitar_casa", { p_id: c.id }), (t) => setEnlace(`${location.origin}/activar#${t}`));
  if (enlace) { const hola = `Hola${c.residente ? ", " + c.residente.split(" ")[0] : ""}.`, guia = location.origin + "/guia"; const texto = c.cuenta_at ? `${hola} Crea tu contraseña nueva de Kora aquí. El enlace sirve una vez y vence en 7 días:\n${enlace}\n\nSi tienes dudas de cómo se usa:\n${guia}`
      : `${hola} Te damos la bienvenida a Kora, la app para dar entrada a tus visitas en ${fracc.nombre} (${c.nombre}).\n\n*1. Activa tu cuenta.* El enlace sirve una vez y vence en 7 días:\n${enlace}\n\n*2. Mira cómo se usa* y ponla en tu celular:\n${guia}`;
    return <Sheet title="Enlace listo" onClose={() => cierra()}><div className="stack"><p>Envíalo solo a <b>{c.residente || c.nombre}</b>. Lleva su bienvenida, el enlace para activar su cuenta y una guía con dibujos.</p><a className="btn primary" href={`https://wa.me/52${c.telefono}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"><Icon n="chat" />Enviar por WhatsApp</a><button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(texto); setError(""); setPaso("copiado"); } catch { setError("No se pudo copiar."); } }}><Icon n={paso === "copiado" ? "check" : "copiar"} />{paso === "copiado" ? "Copiado" : "Copiar mensaje"}</button>{error && <p className="note bad" role="alert">{error}</p>}</div></Sheet>; }
  if (paso === "cambio" || paso === "baja") return <Sheet title={paso === "baja" ? "Dar de baja" : "Cambió el residente"} onClose={() => cierra()} onBack={() => setPaso("")}><div className="stack"><p>{paso === "baja" ? <><b>{c.nombre}</b> saldrá de la lista.</> : <><b>{c.nombre}</b> quedará libre para registrar a quien llega.</>} Quien vive ahí perderá su acceso, y sus pases y frecuentes se cancelan. No se puede deshacer.</p>{error && <p className="note bad" role="alert">{error}</p>}<button className="btn solid-danger" disabled={ocupado} onClick={() => hace(() => rpc("soltar_casa", { p_id: c.id, p_baja: paso === "baja" }), () => cierra(paso === "baja" ? "Casa dada de baja" : "Casa lista para el nuevo residente"))}>{paso === "baja" ? "Dar de baja" : "Quitar al residente actual"}</button></div></Sheet>;
  return <Sheet title={c ? c.nombre : "Agregar casa"} onClose={() => cierra()}><div className="stack">
    {c && c.telefono && igual && <button className="btn primary" disabled={ocupado} onClick={invita}><Icon n="chat" />{c.cuenta_at ? "Olvidó su contraseña: nuevo enlace" : c.invitada_at ? "Volver a invitar" : "Invitar por WhatsApp"}</button>}
    <form className="card" onSubmit={(e) => { e.preventDefault(); if (celularMal(f.telefono)) return setError("El celular debe tener 10 dígitos."); hace(() => rpc("guardar_casa", { p_fracc: fracc.id, p_id: c?.id || null, p_nombre: f.nombre, p_residente: f.residente, p_telefono: f.telefono }), () => cierra(c ? "Cambios guardados" : "Casa agregada")); }}>
      <label>Casa o departamento<input required maxLength={60} value={f.nombre} onChange={pon("nombre")} placeholder="Casa 12" autoComplete="off" /></label><label>Residente<input maxLength={120} value={f.residente} onChange={pon("residente")} placeholder="Nombre completo" autoComplete="off" autoCapitalize="words" /></label>
      <label>Celular<input type="tel" inputMode="tel" value={f.telefono} onChange={pon("telefono")} placeholder="10 dígitos" autoComplete="off" /><small>Será su usuario para entrar.</small></label>
      {cambioTel && <p className="note aviso">Al cambiar el celular, el acceso actual se cierra y hay que enviarle otra invitación.</p>}{error && <p className="note bad" role="alert">{error}</p>}
      <button className={c ? "btn" : "btn primary"} disabled={ocupado || igual}>{ocupado ? "Guardando…" : c ? "Guardar cambios" : "Agregar"}</button></form>
    {c && <div className="two"><button className="btn small" onClick={() => setPaso("cambio")}>Cambió el residente</button><button className="btn small danger" onClick={() => setPaso("baja")}>Dar de baja</button></div>}
  </div></Sheet>;
}

function Pegar({ fracc, cierra, existentes }) {
  const [t, setT] = useState(""), [r, setR] = useState(null), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), filas = useMemo(() => leerLista(t, existentes), [t, existentes]), buenas = filas.filter((x) => !x.mal), malas = filas.filter((x) => x.mal);
  const subir = async () => { setOcupado(true); setError(""); try { setR(await rpc("importar_casas", { p_fracc: fracc.id, p_filas: buenas })); } catch (e) { setError(errorText(e)); } setOcupado(false); };
  if (r) return <Sheet title="Lista agregada" onClose={() => cierra()}><div className="stack"><p className="note">Se agregaron <b>{r.ok}</b> casas.</p>{r.malas.length > 0 && <div className="note aviso"><b>No se agregaron {r.malas.length}:</b> {r.malas.slice(0, 20).map((x) => `${x.nombre} (${x.por})`).join(", ")}</div>}<button className="btn primary" onClick={() => cierra()}>Ver casas</button></div></Sheet>;
  return <Sheet title="Pegar lista" onClose={() => cierra()}><div className="stack"><p>En Excel, copia tres columnas en este orden: <b>casa, residente, celular</b>. Pégalas aquí.</p>
    <label>Lista<textarea rows={8} value={t} onChange={(e) => setT(e.target.value)} placeholder={"Casa 1\tAna Ruiz\t5512345678\nCasa 2\tLuis Mora\t5587654321"} /></label>
    <label className="btn" style={{ display: "flex", cursor: "pointer" }}>Elegir archivo CSV<input className="sr" type="file" accept=".csv,text/csv,text/plain" onChange={async (e) => { const a = e.target.files[0]; if (a) setT(await a.text()); }} /></label>
    {filas.length > 0 && <p className={malas.length ? "note aviso" : "note"} role="status"><b>{buenas.length} listas para agregar.</b>{malas.length > 0 && <> {malas.length} no se agregarán: {malas.slice(0, 8).map((x) => `${x.nombre || "fila sin casa"} (${x.mal})`).join(", ")}.</>}</p>}{error && <p className="note bad" role="alert">{error}</p>}
    <button className="btn primary" disabled={!buenas.length || ocupado} onClick={subir}>{ocupado ? "Agregando…" : `Agregar ${buenas.length || ""} casas`}</button></div></Sheet>;
}
