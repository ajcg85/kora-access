"use client";
import { useEffect, useRef } from "react";
import Icon from "./Icon";

export default function Sheet({ title, onClose, onBack, children }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} aria-label={title}>
      <header>{onBack ? <button type="button" className="x" aria-label="Regresar" onClick={onBack}><Icon n="back" /></button> : <span />}<h2>{title}</h2><button type="button" className="x" aria-label="Cerrar" onClick={() => ref.current.close()}><Icon n="close" /></button></header>
      {children}
    </dialog>
  );
}
