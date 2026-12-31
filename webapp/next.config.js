const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const dev = process.env.NODE_ENV === "development";
const csp = ["default-src 'self'", `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob:",
  `connect-src 'self' ${supabase}${dev ? " ws:" : ""}`, "worker-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join("; ");

export default {
  poweredByHeader: false,
  // Cada enlace de prueba entra con su propio icono: /residente/entrar es la misma entrada que "/".
  async rewrites() {
    return { beforeFiles: Object.entries({ residente: "residente", caseta: "seguridad", admin: "admin", central: "kora" }).map(([sub, ruta]) => ({ source: "/", has: [{ type: "host", value: `kora-prueba-${sub}.vercel.app` }], destination: `/${ruta}/entrar` })) };
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" }, // los enlaces de activacion no se filtran a otros sitios
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" }, // quitar al lanzar, solo en la portada
    ] }, { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
};
