import { supabase, rpc } from "./supabase";
// La caseta trabaja siempre con lo guardado en el dispositivo y sube lo pendiente cuando hay internet.
const lee = (k, d) => { try { return JSON.parse(localStorage.getItem("kora-" + k)) ?? d; } catch { return d; } };
const pon = (k, v) => localStorage.setItem("kora-" + k, JSON.stringify(v));
let datos = null, oyentes = new Set(), subiendo = null, foto = null;
const avisa = () => { foto = { datos, turno: lee("turno", null), pendientes: lee("cola", { accesos: [], turnos: [] }).accesos.length, red, fallo }; oyentes.forEach((f) => f()); };
let red = true, fallo = "";
export const ahora = () => Date.now() + (datos?.desfase || 0); // si el reloj de la tableta esta mal, se corrige con el del servidor
export function abre() { datos = lee("caseta", null); avisa(); }
export const suscribe = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const lectura = () => foto;
export const vacia = () => null;

function olvida() { // la cola se conserva: si vuelve a entrar el mismo fraccionamiento, no se pierde nada
  ["caseta", "turno"].forEach((k) => localStorage.removeItem("kora-" + k)); datos = null;
}
export async function desconecta(otro) { olvida(); if (!otro) await supabase.auth.signOut({ scope: "local" }).catch(() => {}); location.replace("/"); }

// Sin red, renovar la sesion puede tardar medio minuto: no se espera tanto para avisar.
const pronto = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("sin red")), 6000))]);
async function sincronizaYa() {
  const { data: s, error: es } = await pronto(supabase.auth.getSession());
  if (es) throw es.name === "AuthRetryableFetchError" ? es : { code: "KA004" }; // sin red se espera; sesion cerrada a distancia, fuera
  if (!s.session) { if (!navigator.onLine) throw new Error("sin red"); throw { code: "KA004" }; }
  const m = await rpc("mi_sesion"), yo = m.find((x) => x.rol === "seguridad");
  if (!yo) throw { code: "KA004", otro: m.length > 0 };
  const cola = lee("cola", { accesos: [], turnos: [] });
  if (cola.fracc && cola.fracc !== yo.fracc.id) localStorage.removeItem("kora-cola");
  else if (cola.accesos.length || cola.turnos.length) {
    const a = cola.accesos.slice(0, 200);
    await rpc("caseta_sube", { p_turnos: cola.turnos, p_accesos: a });
    const q = lee("cola", { accesos: [], turnos: [] }), ids = new Set(a.map((x) => JSON.stringify(x))), ts = new Set(cola.turnos.map((x) => JSON.stringify(x)));
    pon("cola", { ...q, accesos: q.accesos.filter((x) => !ids.has(JSON.stringify(x))), turnos: q.turnos.filter((x) => !ts.has(JSON.stringify(x))) });
  }
  const t0 = Date.now(), d = await rpc("caseta_datos"), viaje = Date.now() - t0, off = Date.parse(d.ahora) - (t0 + viaje / 2);
  // lo que aun no sube sigue a la vista
  const falta = lee("cola", { accesos: [] }).accesos, ids = new Set(falta.map((x) => x.id));
  datos = { ...d, accesos: [...falta, ...d.accesos.filter((x) => !ids.has(x.id))], desfase: Math.abs(off) > 20000 ? off : 0, sync: Date.now() };
  pon("caseta", datos);
}
export function sincroniza() {
  subiendo ||= sincronizaYa().then(() => { red = true; fallo = ""; }).catch(async (e) => {
    if (e?.code === "KA004") return desconecta(e.otro); // otro: cuenta de residente o administrador, conserva su sesion
    red = false; fallo = datos ? "" : "No hay conexión. La primera vez se necesita internet.";
  }).finally(() => { subiendo = null; avisa(); });
  return subiendo;
}
const encola = (k, x) => { const q = lee("cola", { accesos: [], turnos: [] }); pon("cola", { fracc: datos.fracc.id, accesos: q.accesos, turnos: q.turnos, [k]: [...q[k], x] }); };

export function abrirTurno(guardia, caseta, termina) {
  const t = { id: crypto.randomUUID(), guardia_id: guardia.id, guardia: guardia.nombre, caseta_id: caseta?.id || null, caseta: caseta?.nombre || "", inicia: new Date(ahora()).toISOString(), termina: new Date(termina).toISOString() };
  pon("turno", t); encola("turnos", t); avisa(); sincroniza();
}
export function cerrarTurno() {
  const t = lee("turno", null); localStorage.removeItem("kora-turno");
  if (t) encola("turnos", { ...t, cerrado_at: new Date(ahora()).toISOString() });
  avisa(); sincroniza();
}
export function registra(x) {
  const t = lee("turno", null), a = { id: crypto.randomUUID(), turno_id: t?.id, caseta_id: t?.caseta_id, guardia: t?.guardia, ocurrio_at: new Date(ahora()).toISOString(), ...x };
  encola("accesos", a); datos = { ...datos, accesos: [a, ...datos.accesos].slice(0, 400) }; pon("caseta", datos); avisa(); sincroniza();
  return a;
}
// La entrada ya quedo guardada; esto la cambia, este en el dispositivo o ya enviada.
export function corrige(id, cambios) {
  const q = lee("cola", { accesos: [], turnos: [] }), antes = q.accesos.find((x) => x.id === id) || datos.accesos.find((x) => x.id === id); if (!antes) return;
  const a = { ...antes, ...cambios }; pon("cola", { ...q, fracc: datos.fracc.id, accesos: [...q.accesos.filter((x) => x.id !== id), a] });
  datos = { ...datos, accesos: datos.accesos.map((x) => (x.id === id ? a : x)) }; pon("caseta", datos); avisa(); sincroniza();
}
// Quien entro con ese pase y no ha salido, o su ultima entrada.
export const entradas = (accesos) => accesos.filter((a) => a.resultado === "entrada").map((a) => ({ ...a, salio: accesos.some((s) => s.resultado === "salida" && s.motivo === a.id) }));
