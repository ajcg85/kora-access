// Lista pegada de Excel o CSV: casa, residente, celular.
export const celularMal = (t) => { const d = t.replace(/\D/g, ""); return !!t.trim() && !(d.length === 10 || (/^52/.test(d) && (d.length === 12 || d.length === 13))); };
export function leerLista(texto, existentes = []) {
  const filas = [], ya = new Set(existentes.map((x) => x.trim().toLowerCase()));
  for (const linea of texto.split(/\r?\n/)) {
    if (!linea.trim()) continue;
    const sep = linea.includes("\t") ? "\t" : linea.includes(";") ? ";" : ",";
    const [nombre = "", residente = "", tel = ""] = linea.split(sep).map((x) => x.trim().replace(/^"|"$/g, "").trim());
    let telefono = tel.replace(/\D/g, ""); if (telefono.length > 10 && telefono.startsWith("52")) telefono = telefono.slice(-10);
    if (!filas.length && !telefono && /casa|depto|departamento|unidad|domicilio|direcci/i.test(nombre) && !/\d/.test(nombre)) continue; // encabezado
    const k = nombre.toLowerCase(), repetida = ya.has(k); ya.add(k);
    filas.push({ nombre, residente, telefono, mal: !nombre ? "falta la casa" : repetida ? "ya existe" : telefono && telefono.length !== 10 ? "celular incompleto" : null });
  }
  return filas;
}
const celda = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }; // evita formulas al abrir en Excel
export const csv = (filas) => "\ufeff" + filas.map((f) => f.map(celda).join(",")).join("\r\n");
