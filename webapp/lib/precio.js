// Tabla definitiva (30-dic-2026), al mes mas IVA. La misma que la web, la presentacion y el cotizador.
export const SEGMENTOS = [[20, 999], [50, 1490], [100, 2190], [200, 3400]], EXTRA = 15; // arriba de 200: el ultimo segmento mas EXTRA por cada casa de mas
export const deLista = (casas) => !(casas >= 1) ? null : SEGMENTOS.find(([hasta]) => casas <= hasta)?.[1] ?? 3400 + (casas - 200) * EXTRA;
export const mensual = (f) => f.precio ?? (f.casas ? deLista(f.casas) : null);
export const ingreso = (f) => (f.paga && f.activo && !f.baja_at ? (mensual(f) || 0) * (f.anual ? 10 / 12 : 1) : 0);
export const pesos = (n) => "$" + Math.round(n).toLocaleString("es-MX");
// En que esta: [texto, color, cuantos dias quedan]
export function situacion(f, hoy = new Date().toLocaleDateString("en-CA")) {
  if (f.baja_at) return ["De baja", "", null]; if (!f.activo) return ["En pausa", "bad", null]; if (f.paga) return ["Cliente", "ok", null]; if (!f.prueba_hasta) return ["Prueba", "", null];
  const d = Math.round((Date.parse(f.prueba_hasta) - Date.parse(hoy)) / 864e5); return d < 0 ? ["Prueba vencida", "bad", d] : [d === 0 ? "Vence hoy" : `Prueba, ${d} ${d === 1 ? "día" : "días"}`, d <= 7 ? "aviso" : "", d];
}
export const usuarioDe = (nombre) => ("admin-" + nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fraccionamiento|condominio|residencial|privada|conjunto|de|del|la|las|los|el)\b/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")).slice(0, 32).replace(/-$/, "");
