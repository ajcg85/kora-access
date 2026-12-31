import "./globals.css";
import localFont from "next/font/local";
import SW from "../components/SW";

const onest = localFont({ src: "./fonts/onest.woff2", weight: "100 900", variable: "--onest" });
export const metadata = { title: "Kora", description: "Pases QR para las visitas de tu fraccionamiento.", robots: { index: false }, manifest: "/kora.webmanifest", appleWebApp: { capable: true, title: "Kora", statusBarStyle: "default" }, formatDetection: { telephone: false } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F2F3F0" }, { media: "(prefers-color-scheme: dark)", color: "#0B1018" }] };
export default function Layout({ children }) { return <html lang="es-MX" className={onest.variable}><body>{children}<SW /></body></html>; }
