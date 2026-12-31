import test from "node:test"; import assert from "node:assert/strict"; import http from "node:http";
import { enZona, partes, vigencia, lineas, listaDias, masDias, horaMin } from "../lib/tiempo.js";
import { leer, revisar } from "../lib/pase.js"; import { deLista, ingreso, situacion, usuarioDe } from "../lib/precio.js"; import { celularMal, leerLista, csv } from "../lib/lista.js"; import { fuerte, pinFacil, pinHash } from "../lib/clave.js";
import { handler, fuerte as fuerteSrv } from "../supabase/functions/kora/index.ts";
const Z = "America/Mexico_City", F = "0f1e2d3c-0000-4000-8000-000000000000", ID = "11111111-2222-4333-8444-555555555555";

test("horas en la zona del fraccionamiento", () => {
  assert.equal(enZona("2026-12-29", 13 * 60 + 30, Z).toISOString(), "2026-12-29T19:30:00.000Z");
  assert.equal(enZona("2026-12-29", 0, "America/Cancun").toISOString(), "2026-12-29T05:00:00.000Z");
  assert.equal(enZona("2026-07-01", 600, "America/Tijuana").toISOString(), "2026-07-01T17:00:00.000Z"); // horario de verano en la frontera
  assert.deepEqual(partes(new Date("2026-12-30T05:59:00Z"), Z), { ymd: "2026-12-29", min: 1439, dia: 2 });
  assert.equal(masDias("2026-12-31", 1), "2027-01-01");
});
test("textos claros", () => {
  const ahora = Date.parse("2026-12-29T19:30:00Z");
  assert.equal(vigencia({ desde: "2026-12-29T19:30:00Z", hasta: "2026-12-29T23:30:00Z" }, Z, ahora), "hoy de 1:30\u00a0pm a 5:30\u00a0pm");
  assert.equal(vigencia({ desde: "2026-12-29T19:30:00Z", hasta: "2026-12-31T05:59:00Z" }, Z, ahora), "hoy 1:30\u00a0pm a mañana 11:59\u00a0pm");
  assert.deepEqual(lineas({ desde: "2026-12-29T19:30:00Z", hasta: "2026-12-29T23:30:00Z" }, Z), ["Martes 29 de diciembre", "1:30\u00a0pm a 5:30\u00a0pm"]);
  assert.equal(listaDias([5, 1, 3]), "lunes, miércoles y viernes"); assert.equal(listaDias([0, 6]), "sábado y domingo"); assert.equal(horaMin(1440), "11:59\u00a0pm");
});

// Firma real del servidor contra un simulador pequeno
let priv = null, pub = null;
const api = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)).on("end", () => { const j = JSON.parse(b), fn = q.url.split("/").pop(); let o = null;
  if (fn === "crear_pase") o = { id: ID, fracc_id: F, tipo: "visita", nombre: "José Ñandú", casa: "Casa 12", desde: "2026-12-29T19:30:00Z", hasta: "2026-12-29T23:30:00Z", ...j.p };
  if (fn === "srv_clave") o = priv; if (fn === "srv_guarda_clave") { priv = j.p_privada; pub = j.p_publica; o = priv; }
  r.end(JSON.stringify(o)); }); });
await new Promise((ok) => api.listen(0, ok)); test.after(() => api.close());
const pase = async (p = {}) => (await (await handler(new Request("http://x", { method: "POST", body: JSON.stringify({ accion: "pase", pase: p }) }), { url: "http://localhost:" + api.address().port, anon: "a", service: "s" })).json()).codigo;
const ver = (c, iso, extra = {}) => revisar(c, { fracc: F, clave: pub, zona: Z, ahora: Date.parse(iso), ...extra }).then((x) => x.motivo);

test("la caseta valida la firma sin servidor", async () => {
  const c = await pase(), p = leer(c);
  assert.equal(p.nombre, "José Ñandú"); assert.equal(p.id, ID); assert.ok(c.length <= 178, "QR chico: " + c.length); assert.match(c, /^[0-9A-Z $%*+\-./:]+$/); assert.equal(pub.d, undefined, "la llave publica no lleva la privada");
  assert.equal(await ver(c, "2026-12-29T20:00:00Z"), null); assert.equal(await ver(c, "2026-12-29T23:30:00Z"), "vencido"); assert.equal(await ver(c, "2026-12-29T19:00:00Z"), "aun_no");
  assert.equal(await ver(c, "2026-12-29T20:00:00Z", { cancelados: [ID] }), "cancelado"); assert.equal(await ver(c, "2026-12-29T20:00:00Z", { fracc: ID }), "otro"); assert.equal(await ver(c, "2026-12-29T20:00:00Z", { clave: null }), "sin_clave");
  for (const i of [30, 60, 100, 150]) { const x = c.slice(0, i) + (c[i] === "0" ? "1" : "0") + c.slice(i + 1); assert.ok(["alterado", "otro", "no_kora"].includes(await ver(x, "2026-12-29T20:00:00Z")), "alterado en " + i); }
  const lleno = leer(await pase({ tipo: "proveedor", nombre: "Ñ".repeat(80), casa: "C".repeat(60), empresa: "Gas del Valle", placas: "JKL482A" })); assert.equal(lleno.nombre.length, 80); assert.equal(lleno.empresa, "Gas del Valle"); assert.equal(lleno.placas, "JKL482A"); assert.equal(p.empresa, null);
  for (const x of ["", "https://x.com", "K2", "K2ABC", "K2" + "0".repeat(177), "K2" + ":".repeat(177), c.slice(0, -3)]) assert.equal(await ver(x, "2026-12-29T20:00:00Z"), "no_kora");
});
test("personal: solo sus dias y horas", async () => {
  const c = await pase({ tipo: "personal", dias: [1, 3], h_ini: 480, h_fin: 1080, desde: "2026-12-28T06:00:00Z", hasta: "2027-01-04T05:59:00Z" });
  assert.equal(await ver(c, "2026-12-30T15:00:00Z"), null); assert.equal(await ver(c, "2026-12-29T15:00:00Z"), "horario"); assert.equal(await ver(c, "2026-12-30T13:59:00Z"), "horario"); assert.equal(await ver(c, "2026-12-31T00:00:00Z"), "horario");
});
test("lista de Excel", () => {
  const f = leerLista("Casa\tResidente\tCelular\nCasa 1\tAna\t+52 55 1234 5678\nCasa 2\t\t\n\nCasa 3\tLuis\t123");
  assert.deepEqual(f.map((x) => [x.nombre, x.telefono, x.mal]), [["Casa 1", "5512345678", null], ["Casa 2", "", null], ["Casa 3", "123", "celular incompleto"]]);
  assert.deepEqual(leerLista("casa 1,Ana,\nCasa 2,Eva,\nCASA 2,Leo,", ["Casa 1"]).map((x) => x.mal), ["ya existe", null, "ya existe"]);
  assert.ok(celularMal("55123") && !celularMal("") && !celularMal("+52 55 1234 5678") && !celularMal("55-1234-5678"));
  assert.equal(leerLista("Casa 1,Ana,5512345678").length, 1); assert.ok(csv([["=1+1"]]).includes(`"'=1+1"`));
});
test("precios y pruebas", () => {
  assert.deepEqual([0, 1, 20, 21, 50, 51, 100, 101, 200, 201, 500].map(deLista), [null, 999, 999, 1490, 1490, 2190, 2190, 3400, 3400, 3415, 7900]);
  assert.equal(ingreso({ casas: 40, precio: null, paga: true, activo: true, anual: false }), 1490); assert.equal(ingreso({ casas: 12, precio: null, paga: true, activo: true, anual: true }), 832.5); assert.equal(ingreso({ casas: 40, precio: 900, paga: true, activo: true }), 900); assert.equal(ingreso({ casas: 40, paga: true, activo: false }), 0); assert.equal(ingreso({ casas: 40, paga: false, activo: true }), 0);
  assert.deepEqual(situacion({ activo: true, prueba_hasta: "2026-12-31" }, "2026-12-29"), ["Prueba, 2 días", "aviso", 2]); assert.equal(situacion({ activo: true, prueba_hasta: "2026-12-28" }, "2026-12-29")[0], "Prueba vencida"); assert.equal(usuarioDe("Fraccionamiento Peñas de la Ñoña"), "admin-penas-nona");
});
test("claves y PIN", async () => {
  for (const p of ["abcdefg1", "abc1", "Abcdefghi1", "abcdefghi1"]) for (const r of ["residente", "admin"]) assert.equal(fuerte(p, r), fuerteSrv(p, r), p + r);
  for (const x of ["1234", "0000", "1212", "1122", "2580", "1990", "2024"]) assert.ok(pinFacil(x), x); for (const x of ["4071", "8263", "9517", "5719"]) assert.ok(!pinFacil(x), x); assert.notEqual(await pinHash("4071", "a"), await pinHash("4071", "b")); assert.match(await pinHash("4071", "a"), /^[0-9a-f]{64}$/);
});

test("cada acceso se guarda con su nombre, su icono y su pantalla", async () => {
  const { readFileSync, existsSync } = await import("node:fs"), raiz = new URL("../", import.meta.url);
  const v = ["residente", "seguridad", "admin", "kora"].map((r) => { const m = JSON.parse(readFileSync(new URL(`public/iconos/${r}.webmanifest`, raiz))); assert.equal(m.start_url, "/" + r); m.icons.forEach((i) => assert.ok(existsSync(new URL("public" + i.src, raiz)))); assert.ok(existsSync(new URL(`app/${r}/apple-icon.png`, raiz))); return m.name; });
  assert.deepEqual(v, ["Kora Casa", "Kora Caseta", "Kora Admin", "Kora Central"]);
});
