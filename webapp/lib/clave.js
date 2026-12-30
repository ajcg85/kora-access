// Residente: corta y facil. Administracion y caseta: mas fuerte.
export const reglas = (p, rol) => (rol === "residente"
  ? [["8 caracteres o más", p.length >= 8], ["Una letra", /[A-Za-z]/.test(p)], ["Un número", /[0-9]/.test(p)]]
  : [["10 caracteres o más", p.length >= 10], ["Una mayúscula", /[A-Z]/.test(p)], ["Una minúscula", /[a-z]/.test(p)], ["Un número", /[0-9]/.test(p)]]);
export const fuerte = (p, rol) => p.length <= 72 && reglas(p, rol).every(([, ok]) => ok);
// Repetidos, seguidos, pares, anos y la columna central del teclado.
export const pinFacil = (p) => /^(\d)\1{3}$|^(\d\d)\2$|^(\d)\3(\d)\4$|^(19|20)\d\d$|^(2580|0852)$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p);
export async function pinHash(pin, id) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const b = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(id), iterations: 120000 }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
