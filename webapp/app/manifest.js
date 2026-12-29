export default function manifest() {
  return { name: "Kora", short_name: "Kora", start_url: "/", display: "standalone", background_color: "#101826", theme_color: "#101826",
    icons: [{ src: "/icono-192.png", sizes: "192x192", type: "image/png" }, { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" }, { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
