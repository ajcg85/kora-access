// Precios por mes, mas IVA. Pago anual: paga 10 meses y usa 12.
export const PLANES = [[20, 999], [50, 1290], [100, 1690], [200, 2490]];
export const deLista = (casas) => PLANES.find(([hasta]) => casas <= hasta)?.[1] ?? null; // mas de 200: se cotiza
export const mensual = (f) => f.precio ?? (f.casas ? deLista(f.casas) : null);
export const ingreso = (f) => (f.paga && f.activo && !f.baja_at ? (mensual(f) || 0) * (f.anual ? 10 / 12 : 1) : 0);
export const pesos = (n) => "$" + Math.round(n).toLocaleString("es-MX");
// En que esta: [texto, color, cuantos dias quedan]
export function situacion(f, hoy = new Date().toLocaleDateString("en-CA")) {
  if (f.baja_at) return ["De baja", "", null]; if (!f.activo) return ["En pausa", "bad", null]; if (f.paga) return ["Cliente", "ok", null]; if (!f.prueba_hasta) return ["Prueba", "", null];
  const d = Math.round((Date.parse(f.prueba_hasta) - Date.parse(hoy)) / 864e5); return d < 0 ? ["Prueba vencida", "bad", d] : [d === 0 ? "Vence hoy" : `Prueba, ${d} ${d === 1 ? "día" : "días"}`, d <= 7 ? "aviso" : "", d];
}
export const usuarioDe = (nombre) => ("admin-" + nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fraccionamiento|condominio|residencial|privada|conjunto|de|del|la|las|los|el)\b/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")).slice(0, 32).replace(/-$/, "");
