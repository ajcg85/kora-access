"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Icon, { Brand } from "./Icon";
import { Seg } from "./NuevoPase";

const PASOS = [["1-quien", "Elige quién viene", "Visita, proveedor o personal de casa.", "Pantalla de inicio con los botones Visita, Proveedor y Personal de casa"], ["2-datos", "Escribe su nombre y el horario", "El horario ya viene puesto. Cámbialo solo si hace falta.", "Formulario del pase con nombre, día y horario"], ["3-pase", "Toca Compartir pase", "Elige WhatsApp, busca a tu visita y envíalo.", "Pase listo con código y botón Compartir pase"], ["4-caseta", "Tu visita lo muestra al llegar", "La caseta lo lee y pasa. Tú ves a qué hora entró.", "Pantalla verde de la caseta: Puede pasar"]];
const DUDAS = [["¿Mi visita tiene que instalar algo?", "No. Recibe una imagen en su chat y la muestra en la caseta."], ["¿Y si ya no viene?", "Abre el pase y toca Cancelar pase. La caseta deja de aceptarlo."], ["Viene la misma persona seguido", "Al crear el pase, guárdala como frecuente. La próxima vez son dos toques."], ["Olvidé mi contraseña", "Pide a tu administración un enlace nuevo."], ["¿Quién ve mis pases?", "Tú, la caseta y tu administración. Tus vecinos no."]];
// Dibujos de los botones que va a ver en su telefono, con el que debe tocar marcado.
const compartir = "M12 15V3.5M8 7l4-4 4 4M7 10.5H6a1 1 0 00-1 1V20a1 1 0 001 1h12a1 1 0 001-1v-8.5a1 1 0 00-1-1h-1", T = ({ d }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const Puntos = ({ v }) => <svg className="i pts" viewBox="0 0 24 24" aria-hidden="true">{[5, 12, 19].map((n) => <circle key={n} cx={v ? 12 : n} cy={v ? n : 12} r="1.9" />)}</svg>;
const Fila = ({ children, d, toca }) => <span className={"op" + (toca ? " toca" : "")}><span>{children}</span>{d && <T d={d} />}</span>;
const Icono = () => <span className="app"><span><img src="/iconos/residente-192.png" alt="" width="100%" height="100%" /></span>Kora Casa</span>;
const IPHONE = [
  ["Toca los tres puntos", "Están abajo a la derecha, en Safari.", <span className="barra" key="a"><span className="url">kora</span><b className="toca"><Puntos /></b></span>],
  ["Toca Compartir", <>Si ya ves este botón <T d={compartir} /> abajo en la pantalla, tócalo directo.</>, <span className="menu" key="b"><Fila d={compartir} toca>Compartir</Fila><i /><i /></span>],
  ["Baja y toca Agregar a Inicio", "Desliza la lista hacia arriba hasta encontrarlo.", <span className="menu" key="c"><i /><Fila d="M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM12 8.5v7M8.5 12h7" toca>Agregar a Inicio</Fila><i /></span>],
  ["Toca Agregar", "Está arriba a la derecha.", <span className="menu" key="d"><span className="op"><span>Agregar a Inicio</span><b className="azul">Agregar</b></span><span className="op"><Icono /></span></span>]];
const ANDROID = [
  ["Toca los tres puntos", "Están arriba a la derecha, en Chrome.", <span className="barra" key="a"><span className="url">kora</span><b className="toca"><Puntos v /></b></span>],
  ["Toca Agregar a la pantalla principal", "En algunos teléfonos dice Instalar app.", <span className="menu" key="b"><i /><Fila d="M8 3h8a1 1 0 011 1v16a1 1 0 01-1 1H8a1 1 0 01-1-1V4a1 1 0 011-1zM12 9v6M9 12h6" toca>Agregar a la pantalla principal</Fila><i /></span>],
  ["Toca Instalar", "El ícono aparece junto a tus otras apps.", <span className="menu" key="c"><span className="op"><Icono /><b className="azul">Instalar</b></span></span>]];

export default function Guia() {
  const [tel, setTel] = useState("iphone"), [puesta, setPuesta] = useState(false), [boton, setBoton] = useState(false), [otro, setOtro] = useState(false);
  useEffect(() => {
    const u = navigator.userAgent; if (/Android/i.test(u)) setTel("android"); setOtro(/iPhone|iPad/.test(u) && /CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram|GSA/.test(u));
    setPuesta(matchMedia("(display-mode: standalone)").matches || navigator.standalone === true);
    const hay = () => setBoton(!!window.koraInstala), ya = () => setPuesta(true); hay(); addEventListener("kora-instala", hay); addEventListener("appinstalled", ya); return () => { removeEventListener("kora-instala", hay); removeEventListener("appinstalled", ya); };
  }, []);
  const instala = async () => { const e = window.koraInstala; if (!e) return; e.prompt(); await e.userChoice.catch(() => {}); window.koraInstala = null; setBoton(false); }; // si dice que no, quedan los pasos
  return <main className="guia"><header><Brand chica /><Link className="link" href="/">Entrar</Link></header>
    <h1>Así de fácil le das la entrada a tus visitas</h1>
    <p className="note"><b>¿Todavía no tienes contraseña?</b> Regresa al mensaje de tu administración, toca el primer enlace y créala. Es una sola vez.</p>
    <ol className="fotos">{PASOS.map(([f, t, d, alt], i) => <li key={f}><div className={"cel" + (i === 2 ? " abajo" : "")}><img src={`/guia/${f}.webp`} alt={alt} width="640" height="1313" loading={i ? "lazy" : undefined} /></div><h2><span className="n">{i + 1}</span>{t}</h2><p>{d}</p></li>)}</ol>
    {puesta ? <p className="note"><Icon n="check" /> Ya tienes Kora en tu celular.</p> : <section className="poner" id="celular"><h2>Ponla en tu celular</h2><p>Queda como una app más y ya no buscas el enlace.</p>
      <Seg nombre="tel" titulo="¿Qué teléfono tienes?" v={tel} set={setTel} op={[["iphone", "iPhone"], ["android", "Android"]]} />
      {tel === "android" && boton ? <button className="btn primary" onClick={instala}><Icon n="mas" />Poner Kora en mi celular</button> : <>{tel === "iphone" && otro && <p className="note aviso">Abre esta página en <b>Safari</b> para seguir estos pasos.</p>}
        <ol className="dib">{(tel === "iphone" ? IPHONE : ANDROID).map(([t, d, dib], i) => <li key={tel + i}><div className="dibujo" aria-hidden="true">{dib}</div><div><h3><span className="n">{i + 1}</span>{t}</h3><p>{d}</p></div></li>)}</ol></>}
      <figure className="inicio"><div className="cel" role="img" aria-label="Pantalla de un celular con el ícono de Kora entre las demás apps"><div className="tel"><div className="apps">{[...Array(9)].map((_, i) => <i key={i} />)}<span className="k"><img src="/iconos/residente-192.png" alt="" width="50" height="50" />Kora Casa</span><i /><i /></div><div className="fijas"><i /><i /><i /><i /></div></div></div><figcaption><h3>Así se va a ver en tu celular</h3><p>Busca este ícono y tócalo cada vez que quieras crear un pase.</p></figcaption></figure>
      <p className="note"><b>La primera vez te pide entrar.</b> Tu usuario es tu celular, a 10 dígitos, y la contraseña que creaste. Después abre directo.</p></section>}
    <section className="sec"><h2>Dudas comunes</h2><div className="card dudas">{DUDAS.map(([p, r]) => <details key={p}><summary>{p}<Icon n="mas" /></summary><p>{r}</p></details>)}</div></section>
    <Link className="btn primary" href="/">Entrar a Kora</Link>
  </main>;
}
