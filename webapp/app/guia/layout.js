import { acceso } from "../../lib/iconos";
export const metadata = { ...acceso("residente"), title: "Kora" }; // desde aqui el residente guarda la app
export default function Layout({ children }) { return children; }
