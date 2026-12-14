import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verificación del enlace personal de disponibilidad: antes de marcar días,
 * el lector escribe los últimos 4 dígitos de su celular. Si coinciden, se
 * guarda una cookie firmada para no volver a preguntarle en ese aparato.
 * Si el celular cambia, la cookie deja de valer y se le pregunta otra vez.
 */

export const DIGITOS_VERIFICACION = 4;
export const DURACION_VERIFICACION_S = 180 * 24 * 60 * 60; // 6 meses

/** Últimos 4 dígitos de un celular guardado (por ejemplo "+526561234567" → "4567"). */
export function ultimosDigitos(celular: string | null | undefined): string | null {
  const digitos = (celular ?? "").replace(/\D/g, "");
  return digitos.length >= DIGITOS_VERIFICACION ? digitos.slice(-DIGITOS_VERIFICACION) : null;
}

/** ¿Lo que escribió el lector son los últimos 4 dígitos de su celular? Ignora espacios y guiones. */
export function digitosCoinciden(escrito: string, celular: string | null | undefined): boolean {
  const esperado = ultimosDigitos(celular);
  const limpio = escrito.replace(/\D/g, "");
  return esperado !== null && limpio.length === DIGITOS_VERIFICACION && limpio === esperado;
}

export function nombreCookie(token: string): string {
  return `verif_${token.replace(/[^0-9a-f]/gi, "").slice(0, 32)}`;
}

/** Firma que se guarda en la cookie: depende del enlace y del celular actual. */
export function firmaVerificacion(token: string, celular: string, secreto: string): string {
  return createHmac("sha256", secreto).update(`${token}|${ultimosDigitos(celular)}`).digest("hex");
}

export function firmaValida(valor: string | undefined, token: string, celular: string, secreto: string): boolean {
  if (!valor) return false;
  const esperada = Buffer.from(firmaVerificacion(token, celular, secreto));
  const recibida = Buffer.from(valor);
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

/** Secreto del servidor para firmar (nunca llega al navegador). */
export function secretoVerificacion(): string {
  const s = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  return s;
}
