"use client";
import { useEffect, useState } from "react";
import qrcode from "qrcode-generator";
import { CASA, PUERTA } from "./Icon";
import { TIPO } from "../lib/pase";
import { lineas } from "../lib/tiempo";
// El pase es una sola imagen: la visita la recibe en el chat y la muestra. Sin enlaces, cuentas ni pasos.
const W = 1080, H = 1440, TINTA = "#101826", SUAVE = "#565D58";
// Un color por tipo: el guardia y el residente lo distinguen de lejos. [fondo claro, fondo oscuro, texto, pastilla, QR]
const COLOR = { visita: ["#237A5F", "#123F33", "#1B5E4A", "#DDEFE7", "#0E2F26"], proveedor: ["#2C74BC", "#143B68", "#1C5A99", "#DDEAF7", "#0F2A47"], personal: ["#E08A2E", "#A84E10", "#9A4A0C", "#FBE8D3", "#43210A"] };
export async function boleto(p, { fracc, casa, zona }) {
  const letra = getComputedStyle(document.documentElement).getPropertyValue("--onest").trim() || "sans-serif", f = (peso, px) => `${peso} ${px}px ${letra}, sans-serif`;
  await Promise.all([500, 600, 700, 800].map((x) => document.fonts.load(f(x, 40)))).catch(() => {});
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), caja = (x, y, w, h, r, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const di = (t, x, y, max, peso, px, col, lado = "left") => { g.textAlign = lado; g.fillStyle = col; g.letterSpacing = px > 40 ? "-1.5px" : "0px"; do { g.font = f(peso, px); px -= 2; } while (g.measureText(t).width > max && px > 26); let s = t; while (s.length > 3 && g.measureText(s).width > max) s = s.slice(0, -2) + "…"; g.fillText(s, x, y); };
  const [c1, c2, fuerte, pastilla, negro] = COLOR[p.tipo];
  const fondo = g.createLinearGradient(0, 0, W * .6, H); fondo.addColorStop(0, c1); fondo.addColorStop(1, c2); g.fillStyle = fondo; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = "#00000055"; g.shadowBlur = 60; g.shadowOffsetY = 24; caja(44, 44, W - 88, H - 88, 60, "#fff"); g.restore();
  // Encabezado
  const tipo = p.tipo === "personal" ? "Personal" : TIPO[p.tipo]; g.font = f(600, 32); g.letterSpacing = "0px"; const wt = g.measureText(tipo).width + 60;
  di(fracc, 96, 129, W - 192 - wt - 30, 700, 42, TINTA); caja(W - 96 - wt, 82, wt, 66, 33, pastilla); di(tipo, W - 96 - wt / 2, 126, wt, 600, 32, fuerte, "center");
  // QR grande, muy oscuro sobre blanco: se lee aunque el chat lo comprima
  const q = qrcode(0, "M"); q.addData(p.codigo, "Alphanumeric"); q.make(); const n = q.getModuleCount(), m = Math.floor(776 / n), t = m * n, ox = Math.round((W - t) / 2), oy = 172 + Math.round((776 - t) / 2), ojo = (x, y) => (x < 7 && (y < 7 || y >= n - 7)) || (x >= n - 7 && y < 7);
  g.fillStyle = negro; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x) && !ojo(x, y)) g.fillRect(ox + x * m, oy + y * m, m, m);
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) { caja(ox + x * m, oy + y * m, 7 * m, 7 * m, 2 * m, negro); caja(ox + (x + 1) * m, oy + (y + 1) * m, 5 * m, 5 * m, 1.3 * m, "#fff"); caja(ox + (x + 2) * m, oy + (y + 2) * m, 3 * m, 3 * m, .9 * m, negro); }
  const marca = (x, y, alto) => { g.save(); g.translate(x, y); g.scale(alto / 53, alto / 53); g.translate(-8, -6); g.fillStyle = "#1B5E4A"; g.fill(new Path2D(CASA)); g.fillStyle = "#C08A4E"; g.fill(new Path2D(PUERTA), "evenodd"); g.restore(); };
  const lg = 9 * m; caja(W / 2 - lg / 2, oy + t / 2 - lg / 2, lg, lg, 2.2 * m, "#fff"); marca(W / 2 - 3 * m * .906, oy + t / 2 - 3 * m, 6 * m);
  // Corte del boleto
  const corte = 978; g.strokeStyle = "#CBD2C8"; g.lineWidth = 5; g.setLineDash([16, 13]); g.beginPath(); g.moveTo(104, corte); g.lineTo(W - 104, corte); g.stroke(); g.setLineDash([]);
  for (const x of [44, W - 44]) { g.save(); g.beginPath(); g.rect(44, 0, W - 88, H); g.clip(); g.fillStyle = fondo; g.beginPath(); g.arc(x, corte, 32, 0, 7); g.fill(); g.restore(); }
  // Quien, a donde y cuando
  const [a, b] = lineas(p, zona), max = W - 192; di(p.nombre, 96, 1074, max, 700, 76, TINTA); di(p.empresa ? `${p.empresa} · ${casa}` : casa, 96, 1130, max, 500, 40, SUAVE); di(a, 96, 1204, max, 600, 42, TINTA); di(b, 96, 1258, max, 600, 42, fuerte);
  di(`Muéstralo en la caseta · ${p.folio}`, 96, 1354, 640, 500, 31, SUAVE); di("kora", W - 96, 1354, 200, 800, 42, TINTA, "right"); marca(W - 96 - 138, 1313, 46);
  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(new File([x], `pase-${p.nombre.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").trim().replace(/ +/g, "-").toLowerCase() || p.folio}.png`, { type: "image/png" })) : no(new Error("imagen"))), "image/png"));
}

export default function Boleto({ p, fracc, casa, zona, vivo }) {
  const [x, setX] = useState(null), [mal, setMal] = useState(false);
  useEffect(() => { let u, si = true; boleto(p, { fracc, casa, zona }).then((file) => { if (!si) return; u = URL.createObjectURL(file); setX({ file, u, menu: matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [file] }) }); }).catch(() => si && setMal(true)); return () => { si = false; if (u) URL.revokeObjectURL(u); }; }, [p, fracc, casa, zona]);
  const baja = () => { const a = document.createElement("a"); a.href = x.u; a.download = x.file.name; a.click(); };
  // Solo la imagen, sin texto: en iPhone, WhatsApp pierde la imagen si van juntos.
  const manda = async () => { if (!x.menu) return baja(); try { await navigator.share({ files: [x.file] }); } catch (e) { if (e?.name !== "AbortError") baja(); } };
  const [r1, r2] = lineas(p, zona);
  return <>{x ? <img className={vivo ? "boleto" : "boleto no"} src={x.u} width={W} height={H} alt={`Pase de ${p.nombre}. ${fracc}, ${casa}. ${r1}, ${r2}. Código ${p.folio}`} /> : <div className="boleto center">{mal ? <p className="hint">No se pudo mostrar el pase.</p> : <div className="spin" />}</div>}
    {vivo && <button className="btn primary" disabled={!x} onClick={manda}>{!x || x.menu ? "Compartir pase" : "Guardar imagen"}</button>}
    {vivo && x && !x.menu && <p className="hint">Mándala por WhatsApp como cualquier foto.</p>}</>;
}
