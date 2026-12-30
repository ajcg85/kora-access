import { createClient } from "@supabase/supabase-js";

// La llave publicable puede ir en el navegador: el acceso lo limita RLS en la base.
export const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || "http://localhost", process.env.NEXT_PUBLIC_SUPABASE_KEY || "falta-configurar");

const TEXTOS = {
  invalid_credentials: "Usuario o contraseña incorrectos.",
  weak_password: "Revisa los requisitos de la contraseña.",
  same_password: "Usa una contraseña distinta a la anterior.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos.",
  invitacion_vencida: "Este enlace ya se usó o venció. Pide uno nuevo a tu administración.",
  KA001: "Tu administración pausó la creación de pases. Los que ya enviaste siguen funcionando.",
  KA002: "Llegaste al límite de pases de hoy. Intenta mañana.",
  KA003: "Revisa los datos: falta algo o no es válido.",
  KA004: "Ya no tienes acceso a esta sección.",
  KA006: "El servicio de tu fraccionamiento está en pausa. Los pases que ya enviaste siguen funcionando.",
  KA007: "Ese usuario ya existe. Elige otro.",
  KA008: "Debe quedar al menos un dueño que ya haya entrado.",
  23505: "Ya existe una con ese nombre.",
  KA005: "Ya existe una casa con ese nombre.",
};
export const errorText = (e) => TEXTOS[e?.code] || "No se pudo completar. Revisa tu conexión e intenta de nuevo.";

export async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
}
export async function servidor(body) {
  const { data, error } = await supabase.functions.invoke("kora", { body });
  if (error) throw (await error.context?.json?.().catch(() => null)) || error;
  return data;
}
// Usuario o celular: Supabase pide un correo, asi que se arma uno interno que no existe.
export const correo = (u) => {
  const t = u.trim().toLowerCase(), d = t.replace(/[\s()+.-]/g, "");
  if (/^\d+$/.test(d)) return d.slice(-10) + "@usuarios.kora.invalid";
  return t + "@usuarios.kora.invalid";
};
