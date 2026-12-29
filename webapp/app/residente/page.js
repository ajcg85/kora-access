"use client";
import { useCallback, useEffect, useState } from "react";
import useSesion, { Espera, salir, clave, useToast } from "../../components/useSesion";
import { supabase, errorText, rpc } from "../../lib/supabase";
import { dia, hora, mayus, vigencia, vigenciaFija } from "../../lib/tiempo";
import { TIPO, MOTIVOS, estado } from "../../lib/pase";
import Icon, { Brand } from "../../components/Icon";
import NuevoPase from "../../components/NuevoPase";
import ClaveNueva from "../../components/ClaveNueva";
import QR, { guardarImagen } from "../../components/QR";
import Sheet from "../../components/Sheet";

const ICONO = { visita: "persona", proveedor: "caja", personal: "repetir" };
const pide = async (q) => { const { data, error } = await q; if (error) throw error; return data; };

export default function Residente() {
  const s = useSesion("residente"), yo = s.yo;
  const [d, setD] = useState(null), [error, setError] = useState(""), [tab, setTab] = useState("pases"), [nuevo, setNuevo] = useState(null), [ver, setVer] = useState(null), [toast, setToast] = useToast();
  const casa = yo?.casa?.id;
  const carga = useCallback(async () => {
    if (!casa) return;
    try {
      const mes = new Date(Date.now() - 30 * 864e5).toISOString();
      const [pases, accesos, frec] = await Promise.all([
        pide(supabase.from("pases").select("*").eq("casa_id", casa).gte("creado_at", mes).order("creado_at", { ascending: false }).limit(300)),
        pide(supabase.from("accesos").select("id,pase_id,resultado,motivo,metodo,tipo,nombre,empresa,ocurrio_at").eq("casa_id", casa).gte("ocurrio_at", mes).order("ocurrio_at", { ascending: false }).limit(300)),
        pide(supabase.from("frecuentes").select("*").eq("casa_id", casa).order("usado_at", { ascending: false }).limit(30)),
      ]);
      setD({ casa, pases, accesos, frec }); setError("");
    } catch (e) { setError(errorText(e)); }
  }, [casa]);
  useEffect(() => { setD(null); carga(); }, [carga]);
  // Asi se entera de que su visita ya entro, sin recargar.
  useEffect(() => { const f = () => document.visibilityState === "visible" && carga(); const t = setInterval(f, 30000); document.addEventListener("visibilitychange", f); return () => { clearInterval(t); document.removeEventListener("visibilitychange", f); }; }, [carga]);
  if (!yo || !d || d.casa !== casa) return <Espera error={s.error || error} carga={() => { s.carga(); carga(); }} />;

  const z = yo.fracc.zona, vivos = d.pases.filter((p) => ["Vigente", "Programado"].includes(estado(p)[0]) && p.codigo).sort((a, b) => Date.parse(a.desde) - Date.parse(b.desde)), viejos = d.pases.filter((p) => !vivos.includes(p) && p.codigo);
  const entro = (id) => d.accesos.find((a) => a.pase_id === id && a.resultado === "entrada");
  const Fila = ({ p }) => { const [t, c] = estado(p), e = entro(p.id); return <li><button className="row" onClick={() => setVer(p)}><span className={c === "ok" ? "ico" : "ico off"}><Icon n={ICONO[p.tipo]} /></span><span className="grow"><b>{p.nombre}</b><small>{e ? `Entró ${dia(e.ocurrio_at, z)} a las ${hora(e.ocurrio_at, z)}` : mayus(vigencia(p, z))}</small></span><span className={"pill " + (e && c === "ok" ? "ok" : c)}>{e && c === "ok" ? "Ya entró" : t}</span></button></li>; };
  const listo = (p) => { setNuevo(null); setVer({ ...p, recien: true }); carga(); };

  return <main className="shell">
    <div className="hola"><p>{yo.fracc.nombre}</p><h1>{yo.casa.nombre}</h1></div>
    {error && <p className="note bad" role="alert">{error}</p>}
    {tab === "pases" && <>
      {!yo.casa.activo ? <p className="note aviso" role="status"><b>La creación de pases está en pausa.</b> Habla con tu administración. Los pases que ya enviaste siguen funcionando.</p> : <section className="sec"><h2>¿Quién viene?</h2><div className="crear">
        <button onClick={() => setNuevo({ tipo: "visita" })}><Icon n="persona" /><span>Visita<small>Familia y amigos</small></span></button>
        <button onClick={() => setNuevo({ tipo: "proveedor" })}><Icon n="caja" /><span>Proveedor<small>Entregas y servicios</small></span></button>
        <button onClick={() => setNuevo({ tipo: "personal" })}><Icon n="repetir" /><span>Personal de casa<small>Limpieza, jardín. Dura una semana.</small></span></button></div></section>}
      {yo.casa.activo && d.frec.length > 0 && <section className="sec"><h2>Frecuentes</h2><div className="frec">{d.frec.map((x) => <button key={x.id} onClick={() => setNuevo({ tipo: x.tipo, base: x })}><Icon n={ICONO[x.tipo]} /><span>{x.nombre}</span></button>)}</div></section>}
      <section className="sec"><h2>Pases activos</h2>{vivos.length ? <ul className="card rows">{vivos.map((p) => <Fila key={p.id} p={p} />)}</ul> : <p className="card vacio">Aquí verás los pases que crees.</p>}</section>
    </>}
    {tab === "historial" && <><section className="sec"><h2>Entradas a tu casa</h2><p className="hint" style={{ margin: "-8px 4px 0" }}>Últimos 30 días</p>{d.accesos.length ? <ul className="card rows">{d.accesos.map((a) => <li key={a.id} className="row"><span className={a.resultado === "rechazado" ? "ico mal" : a.resultado === "salida" ? "ico off" : "ico"}><Icon n={a.resultado === "rechazado" ? "close" : a.resultado === "salida" ? "salir" : "check"} /></span><span className="grow"><b>{a.nombre || "Sin nombre"}</b><small>{a.resultado === "entrada" ? "Entró" : a.resultado === "salida" ? "Salió" : (MOTIVOS[a.motivo] || MOTIVOS.guardia)[1]} · {dia(a.ocurrio_at, z)} {hora(a.ocurrio_at, z)}</small></span></li>)}</ul> : <p className="card vacio">Todavía no hay entradas.</p>}</section>
      {viejos.length > 0 && <section className="sec"><h2>Pases anteriores</h2><ul className="card rows">{viejos.map((p) => <Fila key={p.id} p={p} />)}</ul></section>}</>}
    {tab === "cuenta" && <Cuenta s={s} frec={d.frec} carga={carga} aviso={setToast} />}
    <div className="dock"><nav className="tabs" aria-label="Secciones">{[["pases", "qr", "Pases"], ["historial", "reloj", "Historial"], ["cuenta", "persona", "Cuenta"]].map(([k, i, t]) => <button key={k} aria-current={tab === k ? "page" : undefined} onClick={() => { setTab(k); scrollTo(0, 0); }}><Icon n={i} />{t}</button>)}</nav></div>
    {nuevo && <NuevoPase {...nuevo} casa={yo.casa} zona={z} onClose={() => setNuevo(null)} onListo={listo} />}
    {ver && <VerPase p={ver} yo={yo} entrada={entro(ver.id)} onClose={() => setVer(null)} onOtra={() => { const { tipo, nombre, empresa, placas, dias, h_ini, h_fin } = ver; setVer(null); setNuevo({ tipo, base: { nombre, empresa, placas, dias, h_ini, h_fin } }); }} onCancelado={() => { setVer(null); setToast("Pase cancelado"); carga(); }} />}
    {toast && <p className="toast" role="status"><Icon n="check" />{toast}</p>}
  </main>;
}

function VerPase({ p, yo, entrada, onClose, onOtra, onCancelado }) {
  const z = yo.fracc.zona, [t, c] = estado(p), vivo = c === "ok" || c === "aviso", [seguro, setSeguro] = useState(false), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  const enlace = `${location.origin}/p/${p.enlace}`, texto = `Hola, ${p.nombre.split(" ")[0]}. Este es tu pase para entrar a ${yo.fracc.nombre}, ${yo.casa.nombre}. Podrás entrar ${vigenciaFija(p, z)}. Muéstralo en la caseta: ${enlace}`;
  const cancelar = async () => { setOcupado(true); try { await rpc("cancelar_pase", { p_id: p.id }); onCancelado(); } catch (e) { setError(errorText(e)); setOcupado(false); } };
  return <Sheet title={p.recien ? "Pase listo" : TIPO[p.tipo]} onClose={onClose}><div className="pase">
    <QR texto={p.codigo} no={!vivo} />
    <div className="stack junto" style={{ gap: 4 }}><h3>{p.nombre}</h3>{p.empresa && <p>{p.empresa}</p>}<p className="hint">{mayus(vigencia(p, z))}</p></div>
    {vivo ? <><a className="btn primary" href={"https://wa.me/?text=" + encodeURIComponent(texto)} target="_blank" rel="noreferrer"><Icon n="chat" />Enviar por WhatsApp</a><button className="btn" onClick={() => guardarImagen(p, [p.nombre, `${yo.fracc.nombre}, ${yo.casa.nombre}`, mayus(vigenciaFija(p, z))])}><Icon n="bajar" />Guardar imagen</button></> : <><p className="note">Este pase está {t === "Cancelado" ? "cancelado" : "terminado"}.</p>{yo.casa.activo && <button className="btn primary" onClick={onOtra}>Crear otro igual</button>}</>}
    <dl className="card facts" style={{ padding: "6px 20px" }}><div><dt>Código</dt><dd className="folio">{p.folio}</dd></div>{p.placas && <div><dt>Placas</dt><dd>{p.placas}</dd></div>}<div><dt>Entrada</dt><dd>{entrada ? `${dia(entrada.ocurrio_at, z)}, ${hora(entrada.ocurrio_at, z)}` : "Todavía no llega"}</dd></div></dl>
    {error && <p className="note bad" role="alert">{error}</p>}
    {vivo && (seguro ? <div className="stack"><p>Ya no podrá entrar con este pase. ¿Lo cancelas?</p><button className="btn solid-danger" disabled={ocupado} onClick={cancelar}>Sí, cancelar pase</button><button className="btn" onClick={() => setSeguro(false)}>No, dejarlo</button></div> : <button className="link down" style={{ justifySelf: "center" }} onClick={() => setSeguro(true)}>Cancelar pase</button>)}
  </div></Sheet>;
}

function Cuenta({ s, frec, carga, aviso }) {
  const { yo, lista, elegir } = s, [cambia, setCambia] = useState(false), [actual, setActual] = useState(""), [nueva, setNueva] = useState(""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  const quitar = async (id) => { const { error: e } = await supabase.from("frecuentes").delete().eq("id", id); if (e) setError(errorText(e)); else { aviso("Quitado de frecuentes"); carga(); } };
  const guardar = async (e) => { e.preventDefault(); setOcupado(true); setError("");
    try {
      const { data } = await supabase.auth.getUser(); const r = await supabase.auth.signInWithPassword({ email: data.user.email, password: actual }); if (r.error) throw r.error;
      const u = await supabase.auth.updateUser({ password: nueva, current_password: actual }); if (u.error) throw u.error; setCambia(false); setActual(""); setNueva(""); aviso("Contraseña cambiada");
    } catch (x) { setError(x?.code === "invalid_credentials" ? "Tu contraseña actual no es correcta." : errorText(x)); } setOcupado(false); };
  return <>
    <section className="sec"><h2>Tu casa</h2>{lista.length > 1 && <ul className="card rows">{lista.map((m) => <li key={clave(m)}><button className="row" onClick={() => elegir(m)}><span className="ico"><Icon n="casa" /></span><span className="grow"><b>{m.casa.nombre}</b><small>{m.fracc.nombre}</small></span>{m === yo && <span className="pill ok">Viendo</span>}</button></li>)}</ul>}
      <dl className="card facts" style={{ padding: "6px 20px" }}><div><dt>Residente</dt><dd>{yo.casa.residente || "Sin nombre"}</dd></div><div><dt>Usuario</dt><dd>{yo.casa.telefono}</dd></div></dl><p className="hint" style={{ margin: "0 4px" }}>¿Algo está mal? Tu administración lo corrige.</p></section>
    {frec.length > 0 && <section className="sec"><h2>Frecuentes</h2><ul className="card rows">{frec.map((x) => <li key={x.id} className="row"><span className="grow"><b>{x.nombre}</b><small>{x.empresa || TIPO[x.tipo]}</small></span><button className="link down" onClick={() => quitar(x.id)} aria-label={`Quitar a ${x.nombre}`}>Quitar</button></li>)}</ul></section>}
    <section className="stack">{error && !cambia && <p className="note bad" role="alert">{error}</p>}<button className="btn" onClick={() => { setError(""); setCambia(true); }}>Cambiar contraseña</button><a className="btn" href="/privacidad">Aviso de privacidad</a><button className="btn danger" onClick={salir}>Salir</button></section>
    {cambia && <Sheet title="Cambiar contraseña" onClose={() => setCambia(false)}><form className="card" onSubmit={guardar}><label>Contraseña actual<input type="password" required autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} /></label><ClaveNueva value={nueva} onChange={setNueva} rol="residente" />{error && <p className="note bad" role="alert">{error}</p>}<button className="btn primary" disabled={ocupado}>Guardar</button></form></Sheet>}
  </>;
}
