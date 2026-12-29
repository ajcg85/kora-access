import Link from "next/link";
export const metadata = { title: "Aviso de privacidad | Kora" };
export default function Privacidad() {
  return <main className="prose"><p><Link href="/">Volver</Link></p><h1>Aviso de privacidad</h1><p className="note aviso">Borrador para pruebas. Debe revisarlo un abogado y completarse con los datos del responsable antes de usar Kora con residentes reales.</p>
    <h2>Quién usa tus datos</h2><p>Tu fraccionamiento decide para qué se usan. Kora los guarda y los procesa por su encargo.</p>
    <h2>Qué guardamos</h2><p>De residentes: casa, nombre y celular. De visitas y proveedores: nombre, empresa, placas si se capturan, y la hora de entrada, salida o rechazo. De los guardias: nombre y turno.</p>
    <h2>Para qué</h2><p>Para saber quién puede entrar, dejar registro de los accesos y dar cifras a la administración. No vendemos estos datos ni los usamos para publicidad.</p>
    <h2>Quién los ve</h2><p>Cada residente ve solo lo de su casa. La caseta ve lo necesario para dar acceso, incluido el celular de la casa para llamar si hace falta. La administración ve los accesos de su fraccionamiento.</p>
    <h2>Cuánto tiempo</h2><p>El nombre y las placas de las visitas se borran a los 90 días. Después solo quedan cifras sin nombres. Los contactos frecuentes que no uses en 90 días también se borran.</p>
    <h2>Tus derechos</h2><p>Puedes pedir a tu administración ver, corregir o borrar tus datos, u oponerte a su uso.</p></main>;
}
