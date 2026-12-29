// Lo unico que necesita la llave maestra: firmar pases y crear cuentas. Todo lo demas pasa por RLS.
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info", "access-control-allow-methods": "POST, OPTIONS" };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hex = (s) => Uint8Array.from(s.replace(/-/g, "").match(/../g), (x) => parseInt(x, 16));
const min = (d) => Math.floor(Date.parse(d) / 60000);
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
  const cambia = (id, password) => llama("/auth/v1/admin/users/" + id, servicio, { password }, "PUT");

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
        const datos = [b64(hex(x.id)), x.fracc_id.slice(0, 8), TIPOS.indexOf(x.tipo), x.nombre, x.casa, min(x.desde), min(x.hasta), x.empresa || 0, x.placas || 0];
        if (x.dias) datos.push(x.dias.join(""), x.h_ini, x.h_fin);
        const cuerpo = b64(new TextEncoder().encode(JSON.stringify(datos)));
        const key = await crypto.subtle.importKey("jwk", jwk, EC, false, ["sign"]);
        const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(cuerpo));
        x.codigo = `K1.${cuerpo}.${b64(firma)}`;
        await srv("srv_codigo", { p_id: x.id, p_codigo: x.codigo });
        return json(x);
      } catch (e) { await srv("srv_borra_pase", { p_id: x.id }).catch(() => {}); throw e; }
    }
    if (p.accion === "invitacion" || p.accion === "activar") {
      const i = typeof p.token === "string" ? await srv("srv_invitacion", { p_token: p.token }) : null;
      if (!i) throw new Falla("invitacion_vencida", 404);
      if (p.accion === "invitacion") return json({ rol: i.rol, usuario: i.usuario, fracc: i.fracc, casa: i.casa, residente: i.residente, existe: !!i.user_id, ajena: i.ajena });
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
