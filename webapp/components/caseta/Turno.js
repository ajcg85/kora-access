"use client";
import { useEffect, useRef, useState } from "react";
import { pinHash } from "../../lib/clave";
import { abrirTurno, ahora, desconecta } from "../../lib/caseta";
import { aMin, enZona, hora, masDias, partes } from "../../lib/tiempo";
import { Seg } from "../NuevoPase";
import Icon, { Brand } from "../Icon";
import Sheet from "../Sheet";

export default function Turno({ datos, red }) {
  const [quien, setQuien] = useState(null), [ok, setOk] = useState(false), [fuera, setFuera] = useState(false), [seguro, setSeguro] = useState(false);
  const z = datos.fracc.zona, guardias = datos.guardias.filter((g) => !g.relevo), relevo = datos.guardias.find((g) => g.relevo);
  if (ok) return <Horario quien={quien} datos={datos} z={z} atras={() => { setOk(false); setQuien(null); }} />;
  if (quien) return <Pin quien={quien} onOk={() => setOk(true)} atras={() => setQuien(null)} />;
  return <main className="gate"><div className="arriba"><Brand chica /><span className={red ? "pill ok" : "pill aviso"}>{red ? "Con internet" : "Sin internet"}</span></div>
    <div className="medio"><div><p className="hint">{datos.fracc.nombre}</p><h1>¿Quién inicia turno?</h1></div>
      {guardias.length ? <div className="gente">{guardias.map((g) => <button key={g.id} onClick={() => setQuien(g)}><span className="ico"><Icon n="persona" /></span>{g.nombre}</button>)}</div> : <p className="note aviso">Todavía no hay guardias. La administración los agrega en su panel, en Caseta.</p>}</div>
    <div className="stack junto">{relevo && <button className="btn" onClick={() => setQuien(relevo)}>No llegó el relevo</button>}<button className="link" style={{ justifySelf: "center" }} onClick={() => setFuera(true)}>Desconectar este dispositivo</button><a className="link" style={{ justifySelf: "center" }} href="/privacidad">Aviso de privacidad</a></div>
    {fuera && <Sheet title="Desconectar" onClose={() => { setFuera(false); setSeguro(false); }}><div className="stack"><p>Para volver a usar la caseta aquí hará falta el usuario y la contraseña.</p><button className="btn solid-danger" disabled={seguro} onClick={() => { setSeguro(true); desconecta(); }}>Desconectar</button></div></Sheet>}
  </main>;
}

function Pin({ quien, onOk, atras }) {
  const [pin, setPin] = useState(""), [msg, setMsg] = useState(""), [revisa, setRevisa] = useState(false), actual = useRef("");
  const espera = () => { try { return Math.max(0, Math.ceil(((+localStorage.getItem("kora-pin-espera-" + quien.id) || 0) - Date.now()) / 1000)); } catch { return 0; } };
  const toca = async (n) => {
    if (revisa) return; const s = espera(); if (s) return setMsg(`Demasiados intentos. Espera ${s} segundos.`);
    const v = n === "x" ? actual.current.slice(0, -1) : (actual.current + n).slice(0, 4); actual.current = v; setPin(v); setMsg("");
    if (v.length < 4) return;
    setRevisa(true); const bien = (await pinHash(v, quien.id)) === quien.pin_hash; setRevisa(false); actual.current = ""; setPin("");
    const k = "kora-pin-fallas-" + quien.id, f = (+localStorage.getItem(k) || 0) + 1;
    if (bien) { localStorage.removeItem(k); return onOk(); }
    localStorage.setItem(k, f); if (f % 5 === 0) localStorage.setItem("kora-pin-espera-" + quien.id, Date.now() + 60000);
    setMsg(f % 5 === 0 ? "Demasiados intentos. Espera 60 segundos." : "PIN incorrecto. Intenta de nuevo.");
  };
  useEffect(() => { const f = (e) => { if (/^\d$/.test(e.key)) toca(e.key); if (e.key === "Backspace") toca("x"); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); });
  return <main className="gate"><div className="arriba"><button className="x" onClick={atras} aria-label="Regresar"><Icon n="back" /></button></div>
    <div className="medio"><div className="pin"><div><h1>{quien.relevo ? "PIN de relevo" : quien.nombre}</h1><p className="hint">Escribe tu PIN de 4 números</p></div><div className="puntos" role="status" aria-label={`${pin.length} de 4`}>{[0, 1, 2, 3].map((i) => <i key={i} className={i < pin.length ? "on" : ""} />)}</div>
      <p className={msg ? "note bad" : "sr"} role="alert">{msg}</p>
      <div className="teclas">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <button key={n} onClick={() => toca(String(n))}>{n}</button>)}<span /><button onClick={() => toca("0")}>0</button><button onClick={() => toca("x")} aria-label="Borrar"><Icon n="borrar" /></button></div></div></div><span /></main>;
}

function Horario({ quien, datos, z, atras }) {
  const [caseta, setCaseta] = useState(datos.casetas[0]?.id || ""), [dura, setDura] = useState("12"), [fin, setFin] = useState("19:00");
  const calcula = () => { const a = ahora(); if (dura !== "hora") return a + +dura * 3600e3; const h = partes(new Date(a), z), m = aMin(fin); return +enZona(m <= h.min ? masDias(h.ymd, 1) : h.ymd, m, z); };
  return <main className="gate"><div className="arriba"><button className="x" onClick={atras} aria-label="Regresar"><Icon n="back" /></button></div>
    <div className="medio"><h1>Hola, {quien.nombre.split(" ")[0]}</h1><div className="card stack">
      {datos.casetas.length > 1 && <label>Caseta<select value={caseta} onChange={(e) => setCaseta(e.target.value)}>{datos.casetas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>}
      <Seg nombre="dura" titulo="¿Cuánto dura tu turno?" v={dura} set={setDura} op={[["8", "8 h"], ["12", "12 h"], ["24", "24 h"], ["hora", "Otra"]]} />
      {dura === "hora" && <label>Termina a las<input type="time" required value={fin} onChange={(e) => setFin(e.target.value || "19:00")} /></label>}
      <p className="note">Tu turno termina a las <b>{hora(calcula(), z)}</b>.</p></div></div>
    <button className="btn primary" style={{ minHeight: 68, borderRadius: 26, fontSize: 21 }} onClick={() => abrirTurno(quien, datos.casetas.find((c) => c.id === caseta), calcula())}>Iniciar turno</button></main>;
}
