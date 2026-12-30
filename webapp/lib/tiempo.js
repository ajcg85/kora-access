// Todo se calcula en la zona del fraccionamiento, no en la del telefono.
const DIAS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export function partes(fecha, zona) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }).formatToParts(fecha).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, dia: DIAS[p.weekday] };
}
// Fecha exacta de un dia y minuto en esa zona.
export function enZona(ymd, minutos, zona) {
  const quiero = Date.parse(ymd + "T00:00:00Z") + minutos * 60000;
  let t = quiero;
  for (let i = 0; i < 2; i++) { const p = partes(new Date(t), zona); t += quiero - (Date.parse(p.ymd + "T00:00:00Z") + p.min * 60000); }
  return new Date(t);
}
export const masDias = (ymd, n) => new Date(Date.parse(ymd + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const aMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const aHora = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const hora = (f, zona) => new Date(f).toLocaleTimeString("es-MX", { timeZone: zona, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap])\.\s?m\./i, (_, x) => `\u00a0${x.toLowerCase()}m`);
export const horaMin = (min) => hora(Date.UTC(2020, 0, 1, 0, min === 1440 ? 1439 : min), "UTC");
export function dia(f, zona, ahora = Date.now()) {
  const a = partes(new Date(f), zona).ymd, h = partes(new Date(ahora), zona).ymd;
  if (a === h) return "hoy"; if (a === masDias(h, 1)) return "mañana"; if (a === masDias(h, -1)) return "ayer";
  return new Date(f).toLocaleDateString("es-MX", { timeZone: zona, weekday: "short", day: "numeric", month: "short" }).replace(",", "");
}
const LETRAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export function listaDias(dias) {
  const d = [...dias].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)), s = d.join("");
  if (d.length === 7) return "todos los días"; if (s === "12345") return "lunes a viernes"; if (s === "123456") return "lunes a sábado";
  return d.map((x) => LETRAS[x]).join(", ").replace(/, ([^,]*)$/, " y $1");
}
// "hoy de 1:30 pm a 5:30 pm"
export function vigencia(p, zona, ahora) {
  if (p.dias) return `${listaDias(p.dias)}, de ${horaMin(p.h_ini)} a ${horaMin(p.h_fin)}, hasta el ${dia(p.hasta, zona, ahora).replace(/^(hoy|mañana)$/, "día de $1")}`;
  const a = dia(p.desde, zona, ahora), b = dia(p.hasta, zona, ahora);
  return a === b ? `${a} de ${hora(p.desde, zona)} a ${hora(p.hasta, zona)}` : `${a} ${hora(p.desde, zona)} a ${b} ${hora(p.hasta, zona)}`;
}
// Las dos lineas del pase, siempre con fecha escrita: la imagen se lee otro dia.
export function lineas(p, zona) {
  if (p.dias) return [mayus(listaDias(p.dias)), `${horaMin(p.h_ini)} a ${horaMin(p.h_fin)}, hasta el ${dia(p.hasta, zona, 0)}`];
  const a = partes(new Date(p.desde), zona).ymd, b = partes(new Date(p.hasta), zona).ymd;
  if (a === b) return [mayus(new Date(p.desde).toLocaleDateString("es-MX", { timeZone: zona, weekday: "long", day: "numeric", month: "long" }).replace(",", "")), `${hora(p.desde, zona)} a ${hora(p.hasta, zona)}`];
  return [`De ${dia(p.desde, zona, 0)}, ${hora(p.desde, zona)}`, `a ${dia(p.hasta, zona, 0)}, ${hora(p.hasta, zona)}`];
}
export const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
