"use client";
import { useState } from "react";
import { fuerte, reglas } from "../lib/clave";
import Icon from "./Icon";
export default function ClaveNueva({ value, onChange, rol, label = "Contraseña nueva" }) {
  const [ver, setVer] = useState(false);
  return <div className="stack junto">
    <label>{label}<input name="nueva" type={ver ? "text" : "password"} required autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={value} aria-describedby="reglas" onChange={(e) => { e.target.setCustomValidity(fuerte(e.target.value, rol) ? "" : "Revisa los requisitos de la contraseña."); onChange(e.target.value); }} /></label>
    <button type="button" className="link" style={{ justifySelf: "start" }} onClick={() => setVer(!ver)}>{ver ? "Ocultar" : "Ver contraseña"}</button>
    <ul id="reglas" className="rules">{reglas(value, rol).map(([t, ok]) => <li key={t} className={ok ? "ok" : ""}><span aria-hidden="true">{ok ? <Icon n="check" /> : "•"}</span>{t}<span className="sr">{ok ? ", listo" : ", falta"}</span></li>)}</ul>
  </div>;
}
