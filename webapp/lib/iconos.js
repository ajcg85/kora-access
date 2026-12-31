// Nombre, icono y manifiesto de cada acceso al guardarlo en el celular. El icono sale de apple-icon.png en la carpeta de cada ruta.
const NOMBRE = { residente: "Kora Casa", seguridad: "Kora Caseta", admin: "Kora Admin", kora: "Kora Central" };
export const acceso = (rol) => ({ title: NOMBRE[rol], manifest: `/iconos/${rol}.webmanifest`, appleWebApp: { capable: true, title: NOMBRE[rol], statusBarStyle: "default" } });
