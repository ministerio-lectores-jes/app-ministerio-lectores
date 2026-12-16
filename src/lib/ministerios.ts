import { normalizarCelular } from "./integrantes";
import { MAX_NOMBRE_GRUPO } from "./horarios";

/**
 * Ministerio de apoyo: un grupo (por ejemplo, Pastoral Juvenil) que cubre todas
 * las lecturas de una misa. No es una persona; tiene un responsable a quien se
 * le avisa qué misas le tocan.
 */
export interface MinisterioApoyo {
  id: string;
  nombre: string;
  responsable: string | null;
  celular: string | null;
  acepta_mensajes: boolean;
  activo: boolean;
}

export type DatosMinisterio = Omit<MinisterioApoyo, "id">;

export type ValidacionMinisterio =
  | { ok: true; datos: DatosMinisterio }
  | { ok: false; errores: Partial<Record<"nombre" | "responsable" | "celular", string>> };

export function validarMinisterio(form: FormData): ValidacionMinisterio {
  const texto = (k: string) => form.get(k)?.toString().trim() ?? "";
  const errores: Partial<Record<"nombre" | "responsable" | "celular", string>> = {};
  const nombre = texto("nombre").replace(/\s+/g, " ");
  if (!nombre) errores.nombre = "Escribe el nombre del grupo, por ejemplo Pastoral Juvenil.";
  else if (nombre.length > MAX_NOMBRE_GRUPO) errores.nombre = `Máximo ${MAX_NOMBRE_GRUPO} letras.`;
  const responsable = texto("responsable").replace(/\s+/g, " ") || null;
  const celTexto = texto("celular");
  const celular = celTexto ? normalizarCelular(celTexto) : null;
  if (celTexto && !celular) errores.celular = "Escribe los 10 dígitos del celular, por ejemplo 656 123 4567.";
  if (celular && !responsable) errores.responsable = "Escribe el nombre de la persona responsable.";
  if (Object.keys(errores).length) return { ok: false, errores };
  return {
    ok: true,
    datos: {
      nombre, responsable, celular,
      acepta_mensajes: !!celular && form.get("acepta_mensajes") === "on",
      activo: form.get("activo") === "on",
    },
  };
}

export interface MisaDelGrupo { dia: string; hora: string }

/** Mensaje para avisarle al responsable qué misas le tocan al grupo en el mes. */
export function textoAvisoGrupo(responsable: string | null, grupo: string, mes: string, misas: MisaDelGrupo[]): string {
  const saludo = responsable ? `Hola ${responsable.split(" ")[0]}` : "Hola";
  const lista = misas.map((m) => `• ${m.dia}, ${m.hora}`).join("\n");
  return `${saludo}, estas son las misas de ${mes} en las que ${grupo} tiene a su cargo las lecturas:\n${lista}\n\n¡Gracias por su apoyo! Dios los bendiga.\nMinisterio de Lectores · Parroquia Jesús El Salvador`;
}
