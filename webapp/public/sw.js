// Paginas: primero internet, y si no hay, la copia guardada. Archivos con version: primero la copia.
const C = "kora-1", LECTOR = "/zxing-3.1.9.wasm", PAGINAS = ["/seguridad", "/residente", "/"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(C).then(async (c) => {
  await c.add(LECTOR);
  for (const p of PAGINAS) {
    const r = await fetch(p, { cache: "no-cache" }); if (!r.ok) throw new Error(p);
    const html = await r.clone().text(); await c.put(p, r);
    const urls = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) || [])];
    await Promise.all(urls.map((u) => c.add(u).catch(() => {})));
  }
  await self.skipWaiting();
})));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (Array.isArray(e.data?.guarda)) e.waitUntil(caches.open(C).then((c) => Promise.all(e.data.guarda.map(async (u) => { if (!(await c.match(u))) await c.add(u).catch(() => {}); })))); });
const espera = (req, ms) => { const a = new AbortController(); const t = setTimeout(() => a.abort(), ms); return fetch(req, { signal: a.signal }).finally(() => clearTimeout(t)); };
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/_next/static/") || u.pathname === LECTOR) return e.respondWith(caches.match(e.request).then((m) => m || fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(C).then((c) => c.put(e.request, k)); } return r; })));
  if (e.request.mode === "navigate" && PAGINAS.includes(u.pathname)) e.respondWith(espera(e.request, 4000).then((r) => { if (r.ok) { const k = r.clone(); caches.open(C).then((c) => c.put(u.pathname, k)); } return r; }).catch(async () => (await caches.match(u.pathname)) || Response.error()));
});
