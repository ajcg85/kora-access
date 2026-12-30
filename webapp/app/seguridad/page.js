"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { abre, ahora, cerrarTurno, corrige, entradas, lectura, registra, sincroniza, suscribe, vacia } from "../../lib/caseta";
import { revisar, leer, MOTIVOS, TIPO } from "../../lib/pase";
import { dia, hora, vigencia } from "../../lib/tiempo";
import Turno from "../../components/caseta/Turno";
import Camara, { prepara } from "../../components/caseta/Camara";
import Icon from "../../components/Icon";
import Sheet from "../../components/Sheet";
import { Seg } from "../../components/NuevoPase";

const TOLERA = 30 * 60000, AVISA = 10 * 60000, REPITE = 2 * 60000, CIERRA = 15000;
export default function Seguridad() {
  const e = useSyncExternalStore(suscribe, lectura, vacia), [vista, setVista] = useState(null), [caso, setCaso] = useState(null), [, late] = useState(0);
  const vistaRef = useRef(null); vistaRef.current = vista || caso;
  useEffect(() => {
    abre(); sincroniza(); prepara().catch(() => {});
    const ver = () => document.visibilityState === "visible" && sincroniza(), t = setInterval(() => (lectura()?.red ? Date.now() % 30000 < 10000 : true) && ver(), 10000), reloj = setInterval(() => {
      late((n) => n + 1); const x = lectura()?.turno; if (x && ahora() > Date.parse(x.termina) + TOLERA && !vistaRef.current) cerrarTurno();
    }, 5000);
    addEventListener("online", ver); document.addEventListener("visibilitychange", ver);
    return () => { clearInterval(t); clearInterval(reloj); removeEventListener("online", ver); document.removeEventListener("visibilitychange", ver); };
  }, []);
  // Pantalla encendida mientras hay turno
  const conTurno = !!e?.turno;
  useEffect(() => { if (!conTurno || !navigator.wakeLock) return; let w; const f = () => document.visibilityState === "visible" && navigator.wakeLock.request("screen").then((x) => { w = x; }).catch(() => {}); f(); document.addEventListener("visibilitychange", f); return () => { document.removeEventListener("visibilitychange", f); w?.release(); }; }, [conTurno]);

  if (!e?.datos) return <main className="center">{e?.fallo ? <><Icon n="nube" /><p role="alert">{e.fallo}</p><button className="btn primary" onClick={sincroniza}>Reintentar</button></> : <><div className="spin" /><p className="hint" role="status">Preparando la caseta…</p></>}</main>;
  const { datos, turno, red, pendientes } = e, z = datos.fracc.zona;
  if (!turno) return <Turno datos={datos} red={red} />;

  const juzga = async (codigo, metodo) => {
    setVista("revisa");
    if (red) await Promise.race([sincroniza(), new Promise((r) => setTimeout(r, 900))]); // por si acaban de cancelarlo
    const d = lectura().datos; if (!d) return;
    const r = await revisar(codigo, { fracc: d.fracc.id, clave: d.fracc.clave_publica, cancelados: d.cancelados, zona: z, ahora: ahora() }), p = r.pase;
    const previa = p && entradas(d.accesos).find((a) => a.pase_id === p.id);
    if (r.motivo) { const x = d.accesos.find((a) => a.resultado === "rechazado" && a.motivo === r.motivo && (a.pase_id || null) === (p?.id || null) && ahora() - Date.parse(a.ocurrio_at) < 60000);
      if (!x) registra({ resultado: "rechazado", motivo: r.motivo, metodo, pase_id: p?.id || null, tipo: p?.tipo, nombre: p?.nombre, empresa: p?.empresa, placas: p?.placas, casa: p?.casa }); }
    // Verde: la entrada se guarda sola. Leer el mismo pase dos veces seguidas cuenta una vez.
    const ya = !r.motivo && previa && ahora() - Date.parse(previa.ocurrio_at) < REPITE, reg = r.motivo ? null : ya ? previa : registra({ resultado: "entrada", motivo: null, metodo, pase_id: p.id, tipo: p.tipo, nombre: p.nombre, empresa: p.empresa, placas: p.placas, casa: p.casa });
    setCaso({ ...r, previa: ya ? null : previa, reg, tel: p && d.casas.find((c) => c.nombre === p.casa) }); setVista(null);
  };
  const folio = async (f) => {
    const t = f.toUpperCase().replace(/[^A-Z0-9]/g, ""), busca = () => lectura().datos.pases.find((p) => p.folio === t);
    let p = busca(); if (!p && red) { await sincroniza(); p = busca(); }
    if (!p) return "No encontramos ese código. Revisa las letras o pide que te muestren el QR.";
    juzga(p.codigo, "folio"); return "";
  };
  const falta = Date.parse(turno.termina) - ahora();
  return <main className="gate">
    <div className="arriba"><div><b>{turno.guardia}</b><small>{turno.caseta || datos.fracc.nombre} · <span className="nw">hasta {hora(turno.termina, z)}</span></small></div><button className="btn small" onClick={() => setVista("cerrar")}>Cerrar turno</button></div>
    <div className="medio">
      {falta <= AVISA && <p className="note aviso" role="status">{falta > 0 ? <>Tu turno termina a las <b>{hora(turno.termina, z)}</b>.</> : <><b>Tu turno ya terminó.</b> Puedes seguir hasta las {hora(Date.parse(turno.termina) + TOLERA, z)} mientras llega tu relevo.</>}</p>}
      <button className="gran" onClick={() => setVista("camara")} disabled={vista === "revisa"}>{vista === "revisa" ? <>Revisando…</> : <><Icon n="escanear" />Escanear pase</>}</button>
      {(!red || pendientes > 0) && <p className="note aviso" role="status">{red ? `Enviando ${pendientes} ${pendientes === 1 ? "registro" : "registros"}…` : <><b>Sin internet.</b> Sigue escaneando normal. {pendientes > 0 ? `${pendientes} ${pendientes === 1 ? "registro guardado" : "registros guardados"} aquí; se enviarán solos.` : "Lo que registres se enviará solo."}</>}</p>}
    </div>
    <div className="abajo">{datos.fracc.registro_manual && <button className="btn" onClick={() => setVista("manual")}><Icon n="editar" />Sin pase</button>}<button className="btn" onClick={() => setVista("lista")}><Icon n="reloj" />Entradas</button></div>

    {vista === "camara" && <Camara onLee={(t) => juzga(t, "qr")} onClose={() => setVista(null)} onCodigo={() => setVista("folio")} />}
    {vista === "folio" && <Folio onClose={() => setVista(null)} onListo={folio} />}
    {vista === "manual" && <Manual datos={datos} onClose={() => setVista(null)} />}
    {vista === "lista" && <Lista datos={datos} z={z} onClose={() => setVista(null)} />}
    {vista === "cerrar" && <Sheet title="Cerrar turno" onClose={() => setVista(null)}><div className="stack"><p>La siguiente persona entrará con su nombre y su PIN.</p><button className="btn primary" onClick={() => { setVista(null); cerrarTurno(); }}>Cerrar mi turno</button><button className="btn" onClick={() => setVista(null)}>Seguir en turno</button></div></Sheet>}
    {caso && <Resultado caso={caso} z={z} onFin={() => setCaso(null)} onOtro={() => { setCaso(null); setVista("camara"); }} />}
  </main>;
}

function Resultado({ caso, z, onFin, onOtro }) {
  const { pase: p, motivo, previa, reg, tel } = caso, [placas, setPlacas] = useState(reg?.placas || p?.placas || ""), [conPlacas, setConPlacas] = useState(!!p?.placas), [toco, setToco] = useState(false), foco = useRef(null), fin = useRef(onFin);
  const sale = () => { const x = placas.toUpperCase().replace(/[^A-Z0-9]/g, "") || null; if (reg && x !== (reg.placas || null)) corrige(reg.id, { placas: x }); onFin(); };
  fin.current = sale;
  useEffect(() => { foco.current?.focus(); }, []);
  // Si todo esta bien, la pantalla se quita sola. Si hay algo que confirmar o esta escribiendo, espera.
  useEffect(() => { if (motivo || previa || toco) return; const t = setTimeout(() => fin.current(), CIERRA); return () => clearTimeout(t); }, [motivo, previa, toco]);
  return <div className={motivo ? "fallo no" : "fallo si"} role="alertdialog" aria-label={motivo ? "No puede pasar" : "Puede pasar"}>
    <div className="dice"><Icon n={motivo ? "close" : "check"} /><h1 tabIndex={-1} ref={foco} style={{ outline: 0 }}>{motivo ? "No puede pasar" : "Puede pasar"}</h1>
      {motivo && <p>{MOTIVOS[motivo][0]}.</p>}
      {p && <><p className="quien">{p.nombre}</p><p className="casa">{p.casa}</p><p>{TIPO[p.tipo]}{p.empresa ? `, ${p.empresa}` : ""}</p>{motivo && motivo !== "cancelado" && <p style={{ opacity: .9 }}>Pase para {vigencia({ ...p, dias: p.dias || null }, z, ahora())}</p>}</>}
      {!motivo && previa && <p className="ojo">Ya entró {dia(previa.ocurrio_at, z, ahora())} a las {hora(previa.ocurrio_at, z)}. Confirma que sea la misma persona.</p>}
      {!motivo && conPlacas && <label>Placas<input value={placas} onFocus={() => setToco(true)} onChange={(e) => setPlacas(e.target.value)} maxLength={10} autoComplete="off" autoCorrect="off" autoCapitalize="characters" /></label>}
      {!motivo && <p role="status">Entrada registrada</p>}
    </div>
    <div className="btns">{motivo ? <>{tel?.telefono && <a className="btn" href={"tel:+52" + tel.telefono}><Icon n="tel" />Llamar a {tel.nombre}</a>}<button className="btn primary" onClick={onOtro}>Escanear otro</button><button className="btn" onClick={onFin}>Terminar</button></>
      : <><button className="btn primary" onClick={sale}>Listo</button><div className="two">{!conPlacas && <button className="btn" onClick={() => { setToco(true); setConPlacas(true); }}>Anotar placas</button>}<button className="btn" style={conPlacas ? { gridColumn: "1/-1" } : undefined} onClick={() => { corrige(reg.id, { resultado: "rechazado", motivo: "guardia" }); onFin(); }}>No dejar pasar</button></div></>}</div>
  </div>;
}

function Folio({ onClose, onListo }) {
  const [v, setV] = useState(""), [msg, setMsg] = useState(""), [ocupado, setOcupado] = useState(false);
  return <Sheet title="Escribir el código" onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); setOcupado(true); const m = await onListo(v); if (m) { setMsg(m); setOcupado(false); } }}>
    <label>Son 6 letras y números, abajo en el pase<input className="folio" autoFocus required minLength={6} maxLength={8} value={v} onChange={(e) => { setV(e.target.value.toUpperCase()); setMsg(""); }} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} style={{ textAlign: "center", minHeight: 64, fontSize: 28 }} /></label>
    {msg && <p className="note bad" role="alert">{msg}</p>}<button className="btn primary" disabled={ocupado}>{ocupado ? "Buscando…" : "Revisar"}</button></form></Sheet>;
}

function Manual({ datos, onClose }) {
  const [f, setF] = useState({ tipo: "visita", nombre: "", empresa: "", placas: "" }), [q, setQ] = useState(""), [casa, setCasa] = useState(null);
  const n = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), t = n(q.trim()), num = (c) => n(c.nombre).split(/[^a-z0-9]+/);
  // Sin escribir: las casas con visitas recientes. Con un numero: primero la casa exacta.
  const cerca = (c) => (num(c).includes(t) ? 0 : num(c).some((x) => x.startsWith(t)) ? 1 : 2), ve = t ? datos.casas.filter((c) => n(`${c.nombre} ${c.residente}`).includes(t)).sort((a, b) => cerca(a) - cerca(b) || a.nombre.localeCompare(b.nombre, "es", { numeric: true })).slice(0, 6) : [...new Set(datos.accesos.map((a) => a.casa))].map((x) => datos.casas.find((c) => c.nombre === x)).filter(Boolean).slice(0, 4);
  const anota = (resultado) => { registra({ resultado, motivo: resultado === "rechazado" ? "guardia" : null, metodo: "manual", casa_id: casa.id, casa: casa.nombre, tipo: f.tipo, nombre: f.nombre.trim() || null, empresa: f.empresa.trim() || null, placas: f.placas.toUpperCase().replace(/[^A-Z0-9]/g, "") || null }); onClose(); };
  if (!casa) return <Sheet title="Llegó sin pase" onClose={onClose}><div className="stack"><label>¿A qué casa va?<input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Número o nombre" autoComplete="off" /></label>{!t && ve.length > 0 && <p className="hint">Con visitas recientes</p>}{ve.length > 0 ? <ul className="card rows">{ve.map((c) => <li key={c.id}><button className="row" onClick={() => setCasa(c)}><span className="grow"><b>{c.nombre}</b><small>{c.residente}</small></span><Icon n="sig" /></button></li>)}</ul> : q.trim() && <p className="vacio">No hay ninguna casa con ese nombre.</p>}</div></Sheet>;
  return <Sheet title={casa.nombre} onClose={onClose} onBack={() => setCasa(null)}><form onSubmit={(e) => { e.preventDefault(); anota("entrada"); }}>
    {casa.telefono ? <a className="btn" href={"tel:+52" + casa.telefono}><Icon n="tel" />Llamar para preguntar</a> : <p className="note aviso">Esta casa no tiene celular registrado.</p>}
    <div className="card stack"><Seg nombre="tipo" titulo="¿Quién es?" v={f.tipo} set={(tipo) => setF({ ...f, tipo })} op={[["visita", "Visita"], ["proveedor", "Proveedor"]]} />
      <label>Nombre<input required minLength={3} maxLength={80} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} autoComplete="off" autoCapitalize="words" /></label>
      {f.tipo === "proveedor" && <label>Empresa<input value={f.empresa} maxLength={60} onChange={(e) => setF({ ...f, empresa: e.target.value })} autoComplete="off" autoCapitalize="words" /></label>}
      <label>Placas, si trae auto<input value={f.placas} maxLength={10} onChange={(e) => setF({ ...f, placas: e.target.value })} autoComplete="off" autoCapitalize="characters" /></label></div>
    <button className="btn primary">La casa autorizó: registrar entrada</button><button type="button" className="btn danger" onClick={() => anota("rechazado")}>No autorizaron la entrada</button></form></Sheet>;
}

function Lista({ datos, z, onClose }) {
  const hoy = entradas(datos.accesos).filter((a) => dia(a.ocurrio_at, z, ahora()) === "hoy" || !a.salio), [ya, setYa] = useState([]);
  return <Sheet title="Entradas de hoy" onClose={onClose}>{hoy.length ? <ul className="card rows">{hoy.map((a) => <li key={a.id} className="row"><span className="grow"><b>{a.nombre || "Sin nombre"}</b><small>{a.casa || leer(datos.pases.find((p) => p.id === a.pase_id)?.codigo || "")?.casa || ""} · {hora(a.ocurrio_at, z)}{a.placas ? ` · ${a.placas}` : ""}</small></span>{a.salio || ya.includes(a.id) ? <span className="pill">Salió</span> : <button className="btn small" onClick={() => { setYa([...ya, a.id]); registra({ resultado: "salida", motivo: a.id, metodo: a.metodo, pase_id: a.pase_id || null, casa_id: a.casa_id || null, tipo: a.tipo, nombre: a.nombre, empresa: a.empresa, placas: a.placas, casa: a.casa }); }}>Marcar salida</button>}</li>)}</ul> : <p className="card vacio">Todavía no hay entradas.</p>}</Sheet>;
}
