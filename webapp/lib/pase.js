import { partes } from "./tiempo.js";
// El QR lleva los datos del pase y la firma del servidor. La caseta solo necesita la llave publica: funciona sin internet.
const TIPOS = ["visita", "proveedor", "personal"];
const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const uuid = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

export function leer(codigo) {
  try {
    const [v, cuerpo, firma, extra] = codigo.trim().split(".");
    if (v !== "K1" || !firma || extra !== undefined) return null;
    const d = JSON.parse(new TextDecoder().decode(bytes(cuerpo)));
    const id = uuid(bytes(d[0]));
    if (id.length !== 36 || !TIPOS[d[2]] || !Number.isFinite(d[5]) || !Number.isFinite(d[6])) return null;
    return { id, fracc: d[1], tipo: TIPOS[d[2]], nombre: String(d[3]), casa: String(d[4]), desde: d[5] * 60000, hasta: d[6] * 60000, empresa: d[7] || null, placas: d[8] || null,
      ...(d[9] ? { dias: [...String(d[9])].map(Number), h_ini: d[10], h_fin: d[11] } : {}) };
  } catch { return null; }
}
export async function firmaValida(codigo, jwk) {
  try {
    const [, cuerpo, firma] = codigo.trim().split(".");
    const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, bytes(firma), new TextEncoder().encode(cuerpo));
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
