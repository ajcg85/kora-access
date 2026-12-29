"use client";
import { useEffect, useRef, useState } from "react";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import Icon from "../Icon";
// Lector propio, guardado en el dispositivo: lee igual en iPhone y Android, y sin internet.
const OP = { formats: ["QRCode"], tryHarder: false, maxNumberOfSymbols: 1 };
export const prepara = () => prepareZXingModule({ overrides: { locateFile: () => "/zxing-3.1.9.wasm" }, fireImmediately: true });
export default function Camara({ onLee, onClose, onCodigo }) {
  const video = useRef(null), lee = useRef(onLee), [error, setError] = useState(""); lee.current = onLee;
  useEffect(() => {
    let vivo = true, flujo, t; const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (!vivo) return flujo.getTracks().forEach((x) => x.stop());
        const v = video.current; v.srcObject = flujo; await v.play();
        await prepara(); if (!vivo) return;
        const paso = async () => {
          if (!vivo) return; const ini = performance.now();
          if (v.readyState >= 2 && v.videoWidth) {
            let txt = null;
            const l = Math.min(v.videoWidth, v.videoHeight), n = Math.min(720, l); c.width = c.height = n; g.drawImage(v, (v.videoWidth - l) / 2, (v.videoHeight - l) / 2, l, l, 0, 0, n, n);
            txt = (await readBarcodes(g.getImageData(0, 0, n, n), OP))[0]?.text;
            if (txt && vivo) { vivo = false; navigator.vibrate?.(60); return lee.current(txt); }
          }
          t = setTimeout(paso, Math.max(60, performance.now() - ini)); // descansa lo mismo que trabaja: no calienta el equipo
        };
        paso();
      } catch (e) { if (vivo) setError(e.name === "NotAllowedError" ? "Falta el permiso de la cámara. Actívalo en los ajustes del navegador, o escribe el código." : "No se pudo abrir la cámara. Escribe el código del pase."); }
    })();
    return () => { vivo = false; clearTimeout(t); flujo?.getTracks().forEach((x) => x.stop()); };
  }, []);
  return <div className="camara" role="dialog" aria-label="Escanear pase"><video ref={video} playsInline muted />
    <header><span>Apunta al código QR</span><button className="x" onClick={onClose} aria-label="Cerrar cámara"><Icon n="close" /></button></header>
    {error ? <p style={{ placeSelf: "center", padding: 24, textAlign: "center", fontSize: 20 }} role="alert">{error}</p> : <div className="mira" />}
    <footer><button className="btn" onClick={onCodigo}>Escribir el código</button></footer></div>;
}
