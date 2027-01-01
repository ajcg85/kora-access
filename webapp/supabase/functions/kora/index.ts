// Lo unico que necesita la llave maestra: firmar pases y crear cuentas. Todo lo demas pasa por RLS.
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info", "access-control-allow-methods": "POST, OPTIONS" };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
const hex = (s) => Uint8Array.from(s.replace(/-/g, "").match(/../g), (x) => parseInt(x, 16));
const min = (d) => Math.floor(Date.parse(d) / 60000), BASE = Date.UTC(2026, 0, 1) / 60000;
// Base 45: un QR la guarda mas apretada, con menos cuadros. El formato esta descrito en lib/pase.js
const A45 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const a45 = (b) => { let o = ""; for (let i = 0; i < b.length; i += 2) { const dos = i + 1 < b.length; let n = dos ? b[i] * 256 + b[i + 1] : b[i]; for (let k = dos ? 3 : 2; k--; n = Math.floor(n / 45)) o += A45[n % 45]; } return o; };
const num = (n, k) => { const o = []; while (k--) { o.unshift(n % 256); n = Math.floor(n / 256); } return o; };
const texto = (t) => { const b = new TextEncoder().encode(t || ""); return [b.length, ...b]; };
const EC = { name: "ECDSA", namedCurve: "P-256" };
const TIPOS = ["visita", "proveedor", "personal"];
export const fuerte = (p, rol) => typeof p === "string" && p.length <= 72 && /[A-Za-z]/.test(p) && /[0-9]/.test(p) && (rol === "residente" ? p.length >= 8 : p.length >= 10 && /[A-Z]/.test(p) && /[a-z]/.test(p));

class Falla extends Error { constructor(code, status = 400) { super(code); this.code = code; this.status = status; } }

export async function handler(req, env) {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ code: "metodo" }, 405);
  const servicio = { apikey: env.service, authorization: "Bearer " + env.service, "content-type": "application/json" };
  const llama = async (path, headers, body, method = "POST") => {
    const r = await fetch(env.url + path, { method, headers, body: JSON.stringify(body) });
    const t = await r.text(), d = t ? JSON.parse(t) : null;
    if (!r.ok) throw new Falla(d?.code && String(d.code).startsWith("KA") ? d.code : d?.error_code || "error", r.status >= 500 ? 500 : r.status);
    return d;
  };
  const srv = (fn, body) => llama("/rest/v1/rpc/" + fn, servicio, body);
  const auth = req.headers.get("authorization") || "";
  const yo = (fn, body) => llama("/rest/v1/rpc/" + fn, { apikey: env.anon, authorization: auth, "content-type": "application/json" }, body);
  const correo = (u) => u + "@usuarios.kora.invalid";
  const crea = (usuario, password) => llama("/auth/v1/admin/users", servicio, { email: correo(usuario), password, email_confirm: true }).then((u) => u.id);
  const cambia = (id, password) => llama("/auth/v1/admin/users/" + id, servicio, { password, email_confirm: true }, "PUT");

  try {
    const p = await req.json();
    if (p.accion === "pase") {
      const x = await yo("crear_pase", { p: p.pase });
      try {
        let jwk = await srv("srv_clave", { p_fracc: x.fracc_id });
        if (!jwk) {
          const k = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
          const [pub, priv] = await Promise.all([crypto.subtle.exportKey("jwk", k.publicKey), crypto.subtle.exportKey("jwk", k.privateKey)]);
          jwk = await srv("srv_guarda_clave", { p_fracc: x.fracc_id, p_publica: pub, p_privada: priv });
        }
        const d = min(x.desde), cuerpo = Uint8Array.from([TIPOS.indexOf(x.tipo), ...hex(x.fracc_id).subarray(0, 4), ...hex(x.id), ...num(d - BASE, 3), ...num(min(x.hasta) - d, 2),
          ...(x.dias ? [x.dias.reduce((m, n) => m | (1 << n), 0), ...num(x.h_ini, 2), ...num(x.h_fin, 2)] : []), ...[x.nombre, x.casa, x.empresa, x.placas].flatMap(texto)]);
        const key = await crypto.subtle.importKey("jwk", jwk, EC, false, ["sign"]);
        const firma = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, cuerpo));
        x.codigo = "K2" + a45(Uint8Array.from([...cuerpo, ...firma]));
        await srv("srv_codigo", { p_id: x.id, p_codigo: x.codigo });
        return json(x);
      } catch (e) { await srv("srv_borra_pase", { p_id: x.id }).catch(() => {}); throw e; }
    }
    if (p.accion === "invitacion" || p.accion === "activar") {
      const i = typeof p.token === "string" ? await srv("srv_invitacion", { p_token: p.token }) : null;
      if (!i) throw new Falla("invitacion_vencida", 404);
      if (p.accion === "invitacion") return json({ rol: i.rol, usuario: i.usuario, fracc: i.fracc, casa: i.casa, residente: i.residente, existe: !!i.user_id, ajena: i.ajena });
      if (i.rol === "seguridad") throw new Falla("accion");
      let id = i.user_id;
      if (i.ajena) { // la cuenta es de alguien que ya usa Kora: demuestra que es suya con su contrasena actual
        const s = await llama("/auth/v1/token?grant_type=password", { apikey: env.anon, "content-type": "application/json" }, { email: correo(i.usuario), password: String(p.password) }).catch(() => null);
        if (s?.user?.id !== id) throw new Falla("invalid_credentials");
      } else {
        if (!fuerte(p.password, i.rol)) throw new Falla("weak_password");
        if (id) await cambia(id, p.password); else id = await crea(i.usuario, p.password);
      }
      await srv("srv_usa_invitacion", { p_token: p.token, p_user: id });
      return json({ usuario: i.usuario });
    }
    if (p.accion === "conecta") { // el dispositivo de la caseta entra con su enlace, sin contrasena
      const c = typeof p.token === "string" ? await srv("srv_enlace_caseta", { p_token: p.token, p_usar: false }) : null;
      if (!c) throw new Falla("invitacion_vencida", 404);
      if (!c.correo) { const u = "caseta-" + c.fracc.slice(0, 6); await srv("srv_caseta", { p_fracc: c.fracc, p_user: await crea(u, "Aa1" + crypto.randomUUID()) }); c.correo = correo(u); }
      const l = await llama("/auth/v1/admin/generate_link", servicio, { type: "magiclink", email: c.correo });
      if (!(await srv("srv_enlace_caseta", { p_token: p.token, p_usar: true }))) throw new Falla("invitacion_vencida", 404);
      return json({ hash: l.hashed_token });
    }
    if (p.accion === "caseta") {
      if (!(await yo("soy_admin", { p_fracc: p.fracc }))) throw new Falla("KA004", 403);
      if (!fuerte(p.password, "seguridad")) throw new Falla("weak_password");
      const id = await srv("srv_caseta", { p_fracc: p.fracc, p_user: null });
      if (id) { await cambia(id, p.password); await yo("cerrar_caseta", { p_fracc: p.fracc }); }
      else await srv("srv_caseta", { p_fracc: p.fracc, p_user: await crea("caseta-" + p.fracc.slice(0, 6), p.password) });
      return json({ usuario: await yo("usuario_caseta", { p_fracc: p.fracc }) });
    }
    throw new Falla("accion");
  } catch (e) {
    if (!(e instanceof Falla)) console.error(e?.message);
    return json({ code: e instanceof Falla ? e.code : "error" }, e instanceof Falla ? e.status : 500);
  }
}

const D = globalThis.Deno;
if (D) D.serve((req) => handler(req, { url: D.env.get("SUPABASE_URL"), anon: D.env.get("SUPABASE_ANON_KEY"), service: D.env.get("SUPABASE_SERVICE_ROLE_KEY") }));
