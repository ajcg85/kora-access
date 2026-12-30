"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { supabase, rpc, servidor, errorText } from "../../lib/supabase";
import { pinFacil, pinHash } from "../../lib/clave";
import { dia, hora, mayus } from "../../lib/tiempo";
import ClaveNueva from "../ClaveNueva";
import Icon from "../Icon";
import Sheet from "../Sheet";
const pide = async (q) => { const { data, error } = await q; if (error) throw error; return data; };

export default function Caseta({ fracc, aviso }) {
  const [d, setD] = useState(null), [error, setError] = useState(""), [hoja, setHoja] = useState(null);
  const carga = useCallback(async () => { try {
    const [guardias, casetas, turnos, usuario] = await Promise.all([pide(supabase.from("guardias").select("id,nombre,relevo,activo,pin_hash").eq("fracc_id", fracc.id).order("nombre")), pide(supabase.from("casetas").select("*").eq("fracc_id", fracc.id).order("nombre")), pide(supabase.from("turnos").select("id,inicia,termina,cerrado_at,guardias(nombre),casetas(nombre)").eq("fracc_id", fracc.id).order("inicia", { ascending: false }).limit(10)), rpc("usuario_caseta", { p_fracc: fracc.id })]);
    setD({ guardias, casetas, turnos, usuario }); setError(""); } catch (e) { setError(errorText(e)); } }, [fracc.id]);
  useEffect(() => { carga(); }, [carga]);
  const cierra = (m) => { setHoja(null); if (m) aviso(m); carga(); };
  if (!d) return error ? <div className="center"><p role="alert">{error}</p><button className="btn primary" onClick={carga}>Reintentar</button></div> : <div className="center"><div className="spin" /></div>;
  const relevo = d.guardias.find((g) => g.relevo), gs = d.guardias.filter((g) => !g.relevo), z = fracc.zona;
  return <><h1>Caseta</h1>{error && <p className="note bad" role="alert">{error}</p>}
    <div className="grid2">
      <section><div className="head2"><h2>Guardias</h2><button className="btn small primary" onClick={() => setHoja({ t: "guardia" })}><Icon n="mas" />Agregar</button></div>
        <ul className="card rows">{gs.map((g) => <li key={g.id}><button className="row" onClick={() => setHoja({ t: "guardia", g })}><span className={g.activo ? "ico" : "ico off"}><Icon n="persona" /></span><span className="grow"><b>{g.nombre}</b></span>{!g.activo && <span className="pill">Inactivo</span>}<Icon n="sig" /></button></li>)}
          {relevo && <li><button className="row" onClick={() => setHoja({ t: "guardia", g: relevo })}><span className="ico t2"><Icon n="repetir" /></span><span className="grow"><b>PIN de relevo</b><small>Para cuando no llega el siguiente guardia</small></span><span className={relevo.pin_hash ? "pill ok" : "pill aviso"}>{relevo.pin_hash ? "Listo" : "Falta"}</span></button></li>}</ul></section>
      <section><h2>Dispositivos de la caseta</h2><div className="card stack"><p>Manda el enlace al teléfono o tableta de seguridad. Ahí solo se ve la caseta, nunca este panel.</p><button className="btn primary" onClick={() => setHoja({ t: "enlace" })}>Conectar un dispositivo</button><button className="btn" onClick={() => setHoja({ t: "clave" })}>{d.usuario ? "Entrar con contraseña" : "Usar usuario y contraseña"}</button>{d.usuario && <button className="btn danger" onClick={() => setHoja({ t: "fuera" })}>¿Se perdió un dispositivo?</button>}</div></section>
      <section><div className="head2"><h2>Casetas</h2><button className="btn small" onClick={() => setHoja({ t: "caseta" })}><Icon n="mas" />Agregar</button></div><ul className="card rows">{d.casetas.map((c) => <li key={c.id}><button className="row" onClick={() => setHoja({ t: "caseta", c })}><span className={c.activa ? "ico" : "ico off"}><Icon n="escudo" /></span><span className="grow"><b>{c.nombre}</b></span>{!c.activa && <span className="pill">Cerrada</span>}<Icon n="sig" /></button></li>)}</ul></section>
      <section><h2>Últimos turnos</h2>{d.turnos.length ? <ul className="card rows">{d.turnos.map((t) => { const abierto = !t.cerrado_at && Date.parse(t.termina) + 18e5 > Date.now(); return <li key={t.id} className="row"><span className="grow"><b>{t.guardias?.nombre || "Guardia"}</b><small>{mayus(dia(t.inicia, z))} {hora(t.inicia, z)} a {hora(t.cerrado_at || t.termina, z)}{t.casetas ? ` · ${t.casetas.nombre}` : ""}</small></span>{abierto && <span className="pill ok">En turno</span>}</li>; })}</ul> : <p className="card vacio">Aún no hay turnos.</p>}</section>
    </div>
    {hoja?.t === "guardia" && <Guardia g={hoja.g} fracc={fracc} cierra={cierra} />}
    {hoja?.t === "caseta" && <Punto c={hoja.c} fracc={fracc} cierra={cierra} unica={d.casetas.filter((x) => x.activa).length < 2} />}
    {hoja?.t === "enlace" && <Enlace fracc={fracc} cierra={cierra} />}
    {hoja?.t === "clave" && <Clave fracc={fracc} usuario={d.usuario} cierra={cierra} />}
    {hoja?.t === "fuera" && <Fuera fracc={fracc} cierra={cierra} />}
  </>;
}
function useHace() { const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false); return { error, setError, ocupado, hace: async (fn, fin) => { setOcupado(true); setError(""); try { fin(await fn()); } catch (e) { setError(errorText(e)); setOcupado(false); } } }; }

function Guardia({ g, fracc, cierra }) {
  const [nombre, setNombre] = useState(g?.nombre || ""), [pin, setPin] = useState(""), { error, setError, ocupado, hace } = useHace();
  const guarda = (e) => { e.preventDefault(); if (pin && pinFacil(pin)) return setError("Ese PIN es muy fácil de adivinar. Elige otro.");
    hace(async () => { const id = g?.id || crypto.randomUUID(), h = pin ? { pin_hash: await pinHash(pin, id) } : {}; await pide(g ? supabase.from("guardias").update({ ...(g.relevo ? {} : { nombre: nombre.trim() }), ...h }).eq("id", id) : supabase.from("guardias").insert({ id, fracc_id: fracc.id, nombre: nombre.trim(), ...h })); }, () => cierra(g ? "Cambios guardados" : "Guardia agregado")); };
  return <Sheet title={g?.relevo ? "PIN de relevo" : g ? g.nombre : "Agregar guardia"} onClose={() => cierra()}><div className="stack"><form className="card" onSubmit={guarda}>
    {g?.relevo ? <p>Si nadie llega al cambio de turno, la caseta sigue abierta con este PIN y queda registrado como "Administrador". Compártelo solo con quien pueda autorizarlo.</p> : <label>Nombre completo<input required minLength={2} maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" autoCapitalize="words" /></label>}
    <label>{g?.pin_hash ? "PIN nuevo, si quieres cambiarlo" : "PIN de 4 números"}<input name="pin" required={!g?.pin_hash} inputMode="numeric" pattern="\d{4}" maxLength={4} title="4 números" value={pin} onChange={(e) => { setError(""); setPin(e.target.value.replace(/\D/g, "")); }} autoComplete="off" /></label>
    {error && <p className="note bad" role="alert">{error}</p>}<button className="btn primary" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button></form>
    {g && !g.relevo && <button className={g.activo ? "btn danger" : "btn"} disabled={ocupado} onClick={() => hace(() => pide(supabase.from("guardias").update({ activo: !g.activo }).eq("id", g.id)), () => cierra(g.activo ? `${g.nombre} ya no puede iniciar turno` : `${g.nombre} ya puede iniciar turno`))}>{g.activo ? "Ya no trabaja aquí" : "Volver a activar"}</button>}</div></Sheet>;
}
function Punto({ c, fracc, cierra, unica }) {
  const [nombre, setNombre] = useState(c?.nombre || ""), { error, ocupado, hace } = useHace();
  return <Sheet title={c ? c.nombre : "Agregar caseta"} onClose={() => cierra()}><div className="stack"><form className="card" onSubmit={(e) => { e.preventDefault(); hace(() => pide(c ? supabase.from("casetas").update({ nombre: nombre.trim() }).eq("id", c.id) : supabase.from("casetas").insert({ fracc_id: fracc.id, nombre: nombre.trim() })), () => cierra("Caseta guardada")); }}><label>Nombre<input required maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Caseta norte" autoComplete="off" /></label>{error && <p className="note bad" role="alert">{error}</p>}<button className="btn primary" disabled={ocupado}>Guardar</button></form>
    {c && !(c.activa && unica) && <button className={c.activa ? "btn danger" : "btn"} disabled={ocupado} onClick={() => hace(() => pide(supabase.from("casetas").update({ activa: !c.activa }).eq("id", c.id)), () => cierra("Listo"))}>{c.activa ? "Cerrar esta caseta" : "Volver a abrir"}</button>}</div></Sheet>;
}
function Enlace({ fracc, cierra }) {
  const [url, setUrl] = useState(""), [copiado, setCopiado] = useState(false), [error, setError] = useState("");
  const pideUno = useCallback(() => { setError(""); rpc("invitar_caseta", { p_fracc: fracc.id }).then((t) => setUrl(`${location.origin}/caseta#${t}`)).catch((e) => setError(errorText(e))); }, [fracc.id]);
  const una = useRef(false); useEffect(() => { if (!una.current) { una.current = true; pideUno(); } }, [pideUno]);
  let qr = ""; const q = url && qrcode(0, "M"), n = q ? (q.addData(url), q.make(), q.getModuleCount()) : 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) qr += `M${x} ${y}h1v1h-1z`;
  return <Sheet title="Conectar un dispositivo" onClose={() => cierra()}><div className="stack">{error ? <><p className="note bad" role="alert">{error}</p><button className="btn" onClick={pideUno}>Reintentar</button></> : !url ? <div className="center" style={{ minHeight: 260 }}><div className="spin" /></div> : <>
    <p>Escanéalo con la cámara del dispositivo de la caseta:</p><div className="codigo" role="img" aria-label="Código para conectar el dispositivo"><svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} shapeRendering="crispEdges"><path d={qr} /></svg></div>
    <a className="btn primary" href={"https://wa.me/?text=" + encodeURIComponent(`Abre este enlace en el dispositivo de la caseta de ${fracc.nombre}. Sirve una vez y vence en 24 horas: ${url}`)} target="_blank" rel="noreferrer"><Icon n="chat" />Enviar por WhatsApp</a>
    <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopiado(true); } catch { setError("No se pudo copiar."); } }}><Icon n={copiado ? "check" : "copiar"} />{copiado ? "Copiado" : "Copiar enlace"}</button><p className="hint">Sirve para un solo dispositivo y vence en 24 horas. Para otro, vuelve a abrir esta ventana.</p></>}</div></Sheet>;
}
function Clave({ fracc, usuario, cierra }) {
  const [v, setV] = useState(""), [nuevo, setNuevo] = useState(""), { error, ocupado, hace } = useHace();
  if (nuevo) return <Sheet title="Acceso listo" onClose={() => cierra()}><div className="stack"><p>En la tableta o el teléfono de la caseta abre <b>{typeof location === "undefined" ? "" : location.host}</b> y entra con:</p><dl className="card facts"><div><dt>Usuario</dt><dd>{nuevo}</dd></div><div><dt>Contraseña</dt><dd>La que acabas de crear</dd></div></dl><button className="btn primary" onClick={() => cierra()}>Entendido</button></div></Sheet>;
  return <Sheet title="Usuario y contraseña" onClose={() => cierra()}><form className="card" onSubmit={(e) => { e.preventDefault(); hace(() => servidor({ accion: "caseta", fracc: fracc.id, password: v }), (r) => setNuevo(r.usuario)); }}>{usuario && <p>Usuario: <b>{usuario}</b></p>}<ClaveNueva value={v} onChange={setV} rol="seguridad" label="Contraseña de la caseta" />{usuario && <p className="note aviso">Los dispositivos conectados se cerrarán y tendrán que conectarse de nuevo.</p>}{error && <p className="note bad" role="alert">{error}</p>}<button className="btn primary" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button></form></Sheet>;
}
function Fuera({ fracc, cierra }) {
  const { error, ocupado, hace } = useHace();
  return <Sheet title="Dispositivo perdido" onClose={() => cierra()}><div className="stack"><p>Se cerrará la caseta en <b>todos</b> los dispositivos y dejarán de ver información en cuanto tengan internet. Después entra de nuevo en los que sí usas.</p><p className="hint">Si alguien más conoce la contraseña, cámbiala en vez de solo desconectar.</p>{error && <p className="note bad" role="alert">{error}</p>}<button className="btn solid-danger" disabled={ocupado} onClick={() => hace(() => rpc("cerrar_caseta", { p_fracc: fracc.id }), () => cierra("Dispositivos desconectados"))}>Desconectar todos</button></div></Sheet>;
}
