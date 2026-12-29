import qrcode from "qrcode-generator";
export function modulos(texto) { const q = qrcode(0, "L"); q.addData(texto, "Byte"); q.make(); return q; }
export default function QR({ texto, no }) {
  const q = modulos(texto), n = q.getModuleCount(); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let k = x; while (k < n && q.isDark(y, k)) k++; d += `M${x} ${y}h${k - x}v1h-${k - x}z`; x = k; }
  return <div className={no ? "qr no" : "qr"} role="img" aria-label="Código QR del pase"><svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} shapeRendering="crispEdges"><path d={d} /></svg></div>;
}
// Tarjeta con el QR para guardar en fotos o mandar como imagen.
export async function imagen(p, lineas) {
  const c = document.createElement("canvas"), W = (c.width = 1080), q = modulos(p.codigo), n = q.getModuleCount(), s = Math.floor(860 / (n + 4)), t = s * (n + 4), ox = Math.floor((W - t) / 2), oy = 330, H = (c.height = oy + t + 250), g = c.getContext("2d");
  const letra = getComputedStyle(document.documentElement).getPropertyValue("--onest").trim() || "sans-serif";
  const ajusta = (txt, max, peso, px) => { do { g.font = `${peso} ${px}px ${letra}, sans-serif`; px -= 2; } while (g.measureText(txt).width > max && px > 24); };
  g.fillStyle = "#101826"; g.fillRect(0, 0, W, H); g.textAlign = "center"; g.fillStyle = "#fff";
  ajusta(lineas[0], 960, 700, 84); g.fillText(lineas[0], W / 2, 150); g.fillStyle = "#C9D3CE"; ajusta(lineas[1], 960, 500, 48); g.fillText(lineas[1], W / 2, 240);
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(ox - 10, oy - 10, t + 20, t + 20, 40); g.fill(); g.fillStyle = "#000";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(ox + (x + 2) * s, oy + (y + 2) * s, s, s);
  g.fillStyle = "#fff"; ajusta(lineas[2], 980, 600, 46); g.fillText(lineas[2], W / 2, oy + t + 100); g.fillStyle = "#C9D3CE"; g.font = `500 38px ${letra}, sans-serif`; g.fillText(`Código ${p.folio}`, W / 2, oy + t + 170);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}
export async function guardarImagen(p, lineas) {
  const b = await imagen(p, lineas), f = new File([b], `pase-${p.folio}.png`, { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch {} return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
