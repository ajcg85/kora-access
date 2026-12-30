import { partes } from "./tiempo.js";
// El QR lleva los datos del pase y la firma del servidor. La caseta solo necesita la llave publica: funciona sin internet.
const TIPOS = ["visita", "proveedor", "personal"];
// Letras que un QR guarda mas apretado (base 45): menos cuadros, mas facil de leer.
const A45 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
export function de45(t) {
  const o = []; for (let i = 0; i < t.length; i += 3) { const v = [...t.slice(i, i + 3)].map((c) => A45.indexOf(c)); if (v.length < 2 || v.includes(-1)) return null; const n = v[0] + v[1] * 45 + (v[2] || 0) * 2025; if (n > (v[2] === undefined ? 255 : 65535)) return null; v[2] === undefined ? o.push(n) : o.push(n >> 8, n & 255); }
  return new Uint8Array(o);
}
const BASE = Date.UTC(2026, 0, 1) / 60000;
const uuid = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

// K2 + [tipo, fracc(4), id(16), desde(3), dura(2), personal: dias, h_ini(2), h_fin(2), textos con su largo] + firma(64)
const partir = (codigo) => { const t = codigo.replace(/[\r\n]+$/, ""); if (!t.startsWith("K2")) return null; const b = de45(t.slice(2)); return b && b.length > 94 ? [b.subarray(0, -64), b.subarray(-64)] : null; };
export function leer(codigo) {
  try {
    const [b] = partir(codigo), tipo = TIPOS[b[0]], n = (i, k) => { let x = 0; while (k--) x = x * 256 + b[i++]; return x; }; if (!tipo) return null;
    const desde = BASE + n(21, 3), p = { id: uuid(b.subarray(5, 21)), fracc: uuid(b.subarray(1, 5)), tipo, desde: desde * 60000, hasta: (desde + n(24, 2)) * 60000 }; let i = 26;
    if (tipo === "personal") { p.dias = [0, 1, 2, 3, 4, 5, 6].filter((d) => b[26] & (1 << d)); p.h_ini = n(27, 2); p.h_fin = n(29, 2); i = 31; }
    for (const k of ["nombre", "casa", "empresa", "placas"]) { const l = b[i++]; if (!(i + l <= b.length)) return null; p[k] = new TextDecoder().decode(b.subarray(i, i + l)) || null; i += l; }
    return i === b.length ? p : null;
  } catch { return null; }
}
export async function firmaValida(codigo, jwk) {
  try {
    const [cuerpo, firma] = partir(codigo), k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, firma, cuerpo);
  } catch { return false; }
}
// null = puede pasar; si no, la razon.
export async function revisar(codigo, { fracc, clave, cancelados = [], zona, ahora = Date.now() }) {
  const p = leer(codigo);
  if (!p) return { pase: null, motivo: "no_kora" };
  if (p.fracc !== fracc.slice(0, 8)) return { pase: null, motivo: "otro" };
  if (!clave) return { pase: null, motivo: "sin_clave" };
  if (!(await firmaValida(codigo, clave))) return { pase: null, motivo: "alterado" };
  let motivo = null;
  if (cancelados.includes(p.id)) motivo = "cancelado";
  else if (ahora >= p.hasta) motivo = "vencido";
  else if (ahora < p.desde - 60000) motivo = "aun_no";
  else if (p.dias) { const h = partes(new Date(ahora), zona); if (!p.dias.includes(h.dia) || h.min < p.h_ini || h.min >= p.h_fin) motivo = "horario"; }
  return { pase: p, motivo };
}
export const MOTIVOS = {
  no_kora: ["Este código no es de Kora", "No es un pase de Kora"], otro: ["El pase es de otro fraccionamiento", "De otro fraccionamiento"], alterado: ["El pase fue modificado", "Pase modificado"],
  sin_clave: ["Conecta la tableta a internet una vez para poder validar", "Sin llave"], cancelado: ["La casa canceló este pase", "Pase cancelado"], vencido: ["El pase ya venció", "Pase vencido"], aun_no: ["El pase todavía no empieza", "Antes de tiempo"],
  horario: ["Hoy o a esta hora no le toca entrar", "Fuera de su horario"], guardia: ["No se le dio el paso", "Decisión del guardia"],
};
export const TIPO = { visita: "Visita", proveedor: "Proveedor", personal: "Personal de casa" };
// Un pase guardado, visto por el residente.
export function estado(p, ahora = Date.now()) {
  if (p.cancelado_at) return ["Cancelado", ""]; if (Date.parse(p.hasta) <= ahora) return ["Terminó", ""]; if (Date.parse(p.desde) > ahora + 60000) return ["Programado", "aviso"]; return ["Vigente", "ok"];
}
