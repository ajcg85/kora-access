// Imita Supabase sobre el Postgres local: permisos y funciones son los reales.
import http from "node:http"; import crypto from "node:crypto"; import pg from "pg";
import { handler } from "../../supabase/functions/kora/index.ts";
const pool = new pg.Pool({ host: "/var/tmp/kora-pg", port: 5545, user: "postgres", database: "postgres" }), PORT = 9933, SRV = "llave-servicio";
const id = (s) => '"' + s.replace(/[^a-z_0-9]/g, "") + '"', b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const claims = (q) => { try { return JSON.parse(Buffer.from((q.headers.authorization || "").split(".")[1], "base64url")); } catch { return null; } };
const nueva = async (u, sid) => { sid ||= (await pool.query("insert into auth.sessions(user_id) values($1) returning id", [u.id])).rows[0].id; const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: u.id, role: "authenticated", session_id: sid, exp }), "x"].join("."), token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: sid, user: { id: u.id, email: u.email, aud: "authenticated" } }; };
const magia = new Map();
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)).on("end", async () => {
  const send = (c, o) => { r.writeHead(c, { ...H, "content-type": "application/json" }); r.end(o === undefined ? "" : JSON.stringify(o)); };
  try {
    if (q.method === "OPTIONS") return send(200, {});
    const u = new URL(q.url, "http://x"), P = u.searchParams, j = b ? JSON.parse(b) : null, srv = q.headers.apikey === SRV && q.headers.authorization === "Bearer " + SRV;
    if (u.pathname === "/functions/v1/kora") { const x = await handler(new Request("http://x", { method: q.method, headers: { authorization: q.headers.authorization || "" }, body: b }), { url: "http://localhost:" + PORT, anon: "anon", service: SRV }); return send(x.status, await x.json()); }
    if (u.pathname.startsWith("/auth/v1/")) { const p = u.pathname.slice(9);
      if (p === "admin/generate_link") { if (!srv) return send(401, {}); const x = (await pool.query("select id from auth.users where email=$1", [j.email])).rows[0]; if (!x) return send(422, {}); magia.set("h" + magia.size, x.id); return send(200, { hashed_token: "h" + (magia.size - 1), verification_type: "magiclink" }); }
      if (p === "verify") { const x = magia.get(j.token_hash); magia.delete(j.token_hash); return x ? send(200, await nueva((await pool.query("select * from auth.users where id=$1", [x])).rows[0])) : send(403, { error_code: "otp_expired", msg: "x" }); }
      if (p.startsWith("admin/users")) { if (!srv) return send(401, {}); if (q.method === "POST") { try { return send(200, (await pool.query("insert into auth.users(email,pw) values($1,$2) returning id,email", [j.email, j.password])).rows[0]); } catch { return send(422, { error_code: "email_exists" }); } } await pool.query("update auth.users set pw=$1 where id=$2", [j.password, p.split("/")[2]]); return send(200, {}); }
      if (p === "token" && P.get("grant_type") === "password") { const x = (await pool.query("select * from auth.users where email=$1 and pw=$2", [j.email, j.password])).rows[0]; return x ? send(200, await nueva(x)) : send(400, { error_code: "invalid_credentials", msg: "x" }); }
      if (p === "token") { const x = (await pool.query("select u.* from auth.sessions s join auth.users u on u.id=s.user_id where s.id=$1", [j.refresh_token])).rows[0]; return x ? send(200, await nueva(x, j.refresh_token)) : send(400, { error_code: "refresh_token_not_found", msg: "x" }); }
      const c = claims(q); if (p === "logout") return send(204); if (!c) return send(401, {});
      if (q.method === "PUT") await pool.query("update auth.users set pw=$1 where id=$2", [j.password, c.sub]);
      return send(200, (await pool.query("select id,email from auth.users where id=$1", [c.sub])).rows[0]); }
    const c = await pool.connect();
    try {
      await c.query("begin"); const me = claims(q); await c.query("set local role " + (srv ? "service_role" : me ? "authenticated" : "anon")); await c.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(me || {})]);
      const t = u.pathname.slice(9); let out = null;
      if (t.startsWith("rpc/")) { const k = Object.keys(j || {}); out = (await c.query(`select to_json(public.${id(t.slice(4))}(${k.map((x, i) => `${id(x)}=>$${i + 1}`)})) v`, k.map((x) => (j[x] && typeof j[x] === "object" ? JSON.stringify(j[x]) : j[x])))).rows[0].v; }
      else { const v = [], w = [], op = (col, x) => { const [, o, y] = x.match(/^(\w+)\.(.*)$/s); if (o === "is") return `${id(col)} is null`; if (o === "ilike") return `${id(col)} ilike $${v.push(y.replaceAll("*", "%"))}`; return `${id(col)} ${{ eq: "=", gte: ">=", lt: "<" }[o]} $${v.push(y)}`; };
        for (const [k, x] of P) if (k === "or") w.push("(" + x.slice(1, -1).split(",").map((s) => { const i = s.indexOf("."); return op(s.slice(0, i), s.slice(i + 1)); }).join(" or ") + ")"); else if (!["select", "order", "offset", "limit", "columns"].includes(k)) w.push(op(k, x));
        const W = w.length ? " where " + w.join(" and ") : "";
        if (q.method === "GET") { const emb = [...(P.get("select") || "").matchAll(/(\w+)\((\w+)\)/g)].map(([, a, b2]) => `(select json_build_object('${b2}', e.${id(b2)}) from public.${id(a)} e where e.id = m.${id(a.replace(/s$/, "") + "_id")}) as ${id(a)}`), cols = (P.get("select") || "*").replace(/,?\w+\(\w+\)/g, "").split(",").map((x) => (x === "*" ? "m.*" : "m." + id(x)));
          out = (await c.query(`select row_to_json(x) j from (select ${[...cols, ...emb]} from public.${id(t)} m${W} order by ${(P.get("order") || "id").split(",").map((o) => id(o.split(".")[0]) + (o.includes(".desc") ? " desc" : ""))} offset ${+P.get("offset") || 0} limit ${+P.get("limit") || 1000}) x`, v)).rows.map((x) => x.j); }
        else if (q.method === "DELETE") await c.query(`delete from public.${id(t)}${W}`, v);
        else if (q.method === "PATCH") { const s = Object.keys(j).map((k) => `${id(k)}=$${v.push(j[k])}`); await c.query(`update public.${id(t)} set ${s}${W}`, v); }
        else { const k = Object.keys(j); await c.query(`insert into public.${id(t)}(${k.map(id)}) values(${k.map((_, i) => "$" + (i + 1))})`, k.map((x) => j[x])); } }
      await c.query("commit"); send(200, out);
    } catch (e) { await c.query("rollback"); if (!String(e.code).startsWith("KA") && e.code !== "23505") console.log("API", q.method, q.url.slice(0, 120), e.code, e.message); send(400, { code: e.code, message: e.message }); } finally { c.release(); }
  } catch (e) { console.log("API?", e.message); send(500, { message: e.message }); }
}); }).listen(PORT);
