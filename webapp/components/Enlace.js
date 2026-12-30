"use client";
import { useState } from "react";
import Icon from "./Icon";
import Sheet from "./Sheet";
// Enlace de un solo uso para crear la contrasena: por WhatsApp o copiado.
export default function Enlace({ titulo, usuario, token, tel, texto, onClose, children }) {
  const [copiado, setCopiado] = useState(false), [error, setError] = useState(""), url = `${location.origin}/activar#${token}`, n = (tel || "").replace(/\D/g, "").slice(-10);
  return <Sheet title={titulo} onClose={onClose}><div className="stack"><p>{children}</p><dl className="card facts" style={{ padding: "6px 20px" }}><div><dt>Usuario</dt><dd>{usuario}</dd></div></dl>
    <a className="btn primary" href={`https://wa.me/${n ? "52" + n : ""}?text=${encodeURIComponent(texto(url))}`} target="_blank" rel="noreferrer"><Icon n="chat" />Enviar por WhatsApp</a>
    <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopiado(true); } catch { setError("No se pudo copiar."); } }}><Icon n={copiado ? "check" : "copiar"} />{copiado ? "Copiado" : "Copiar enlace"}</button>{error && <p className="note bad" role="alert">{error}</p>}</div></Sheet>;
}
