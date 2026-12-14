import { MESES } from "./integrantes";
import { ZONA_PARROQUIA, localAUtc, partesLocales } from "./zona-horaria";

export const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Tipos de integrante a los que se les pide disponibilidad. */
export const TIPOS_LECTOR = ["lector_integrante", "lector_apoyo"] as const;

export interface MisaDelMes {
  id: string;
  inicia_en: string;
  lugar: string;
  lectores_requeridos: number;
  cancelada: boolean;
  grupo?: string | null;
  celebracion: { fecha: string; nombre: string } | null;
}

export interface Periodo {
  id: string;
  mes: string; // YYYY-MM-01
  abre_en: string;
  cierra_en: string;
  cerrado: boolean;
}

/** El mes siguiente al de hoy (en hora de Juárez). */
export function mesSiguiente(ahora: Date = new Date(), zona: string = ZONA_PARROQUIA): { anio: number; mes: number } {
  const p = partesLocales(ahora, zona);
  return p.mes === 12 ? { anio: p.anio + 1, mes: 1 } : { anio: p.anio, mes: p.mes + 1 };
}

/** "2027-01" → { anio: 2027, mes: 1 }; null si no es válido. */
export function leerMes(valor: string | undefined | null): { anio: number; mes: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(valor ?? "");
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12 && anio >= 2024 && anio <= 2100 ? { anio, mes } : null;
}

export const claveMes = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, "0")}`;
export const nombreMes = (anio: number, mes: number) => `${MESES[mes - 1]} ${anio}`;

/** Instantes UTC de inicio y fin (exclusivo) de un mes en hora de Juárez. */
export function rangoDelMes(anio: number, mes: number, zona: string = ZONA_PARROQUIA): { desde: Date; hasta: Date } {
  const sig = mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes: mes + 1 };
  return {
    desde: localAUtc({ anio, mes, dia: 1, hora: 0, minuto: 0 }, zona),
    hasta: localAUtc({ anio: sig.anio, mes: sig.mes, dia: 1, hora: 0, minuto: 0 }, zona),
  };
}

/** "2026-12-06" → "Domingo 6 de diciembre". */
export function nombreDia(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const semana = DIAS_SEMANA[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()];
  return `${semana[0].toUpperCase()}${semana.slice(1)} ${dia} de ${MESES[mes - 1]}`;
}

export function esDomingo(fecha: string): boolean {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay() === 0;
}

/**
 * Lectores sugeridos para una misa generada: lo que diga el horario, pero al menos
 * 4 en Nochebuena y Navidad (24 y 25 de diciembre).
 */
export function lectoresSugeridos(fecha: string, delHorario: number): number {
  return /-12-2[45]$/.test(fecha) ? Math.max(delHorario, 4) : delHorario;
}

/** Hora local "9:00 a. m." de una misa. */
export function horaMisa(iniciaEn: string | Date, zona: string = ZONA_PARROQUIA): string {
  return new Date(iniciaEn).toLocaleTimeString("es-MX", { timeZone: zona, hour: "numeric", minute: "2-digit" });
}

/** Fecha local YYYY-MM-DD de un instante. */
export function fechaLocal(instante: string | Date, zona: string = ZONA_PARROQUIA): string {
  const p = partesLocales(new Date(instante), zona);
  return `${p.anio}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;
}

/** Agrupa las misas por fecha local, en orden. */
export function agruparPorDia<T extends { inicia_en: string }>(misas: T[], zona: string = ZONA_PARROQUIA): [string, T[]][] {
  const grupos = new Map<string, T[]>();
  for (const m of [...misas].sort((a, b) => a.inicia_en.localeCompare(b.inicia_en))) {
    const f = fechaLocal(m.inicia_en, zona);
    grupos.set(f, [...(grupos.get(f) ?? []), m]);
  }
  return [...grupos.entries()];
}

/** Fecha límite "2026-12-25" → instante UTC de las 11:59 p. m. de ese día en Juárez. */
export function finDelDia(fecha: string, zona: string = ZONA_PARROQUIA): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!m) return null;
  return localAUtc({ anio: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]), hora: 23, minuto: 59 }, zona);
}

/** ¿El periodo acepta respuestas en este momento? */
export function periodoAbierto(p: Pick<Periodo, "cerrado" | "cierra_en">, ahora: Date = new Date()): boolean {
  return !p.cerrado && new Date(p.cierra_en) > ahora;
}

/** Texto del mensaje para pedir la disponibilidad por WhatsApp (envío manual). */
export function textoInvitacion(apodo: string, mes: string, enlace: string, limite: string): string {
  return `Hola ${apodo}, ¿qué días de ${mes} puedes leer? Márcalo aquí antes del ${limite}: ${enlace} Dios te bendiga.`;
}

/** Enlace que abre WhatsApp con el mensaje ya escrito para esa persona. */
export function enlaceWhatsApp(celularE164: string, texto: string): string {
  return `https://wa.me/${celularE164.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
}

/**
 * El lector marca días, no horarios. Devuelve los ids de las misas que caen en
 * los días marcados (solo de las misas válidas del mes).
 */
export function misasDeDiasMarcados(
  form: FormData,
  misas: { id: string; inicia_en: string }[],
  zona: string = ZONA_PARROQUIA,
): Set<string> {
  const dias = new Set(form.getAll("dia").map(String));
  return new Set(misas.filter((m) => dias.has(fechaLocal(m.inicia_en, zona))).map((m) => m.id));
}

/** Los tres pasos de la pantalla de Disponibilidad. */
export type PasoDisponibilidad = 1 | 2 | 3;

export function leerPaso(valor: string | undefined | null): PasoDisponibilidad | null {
  return valor === "1" || valor === "2" || valor === "3" ? (Number(valor) as PasoDisponibilidad) : null;
}

/**
 * En qué paso abrir: recién preparado (nadie ha respondido ni se ha enviado nada) → revisar misas;
 * abierta → pedir disponibilidad; cerrada → ver si alcanzan.
 */
export function pasoInicial(abierto: boolean, respondieron: number, enviados: number): PasoDisponibilidad {
  if (!abierto) return 3;
  return respondieron === 0 && enviados === 0 ? 1 : 2;
}

/** Recordatorio corto para quien ya recibió la invitación y no ha respondido. */
export function textoRecordatorioDisponibilidad(apodo: string, mes: string, enlace: string, limite: string): string {
  return `Hola ${apodo}, te recuerdo marcar tus días para ${mes}; se cierra el ${limite}: ${enlace} ¡Gracias!`;
}

/** Mensaje para pedir que alguien cubra una misa a la que le faltan lectores. */
export function textoPedirAyuda(apodo: string, dia: string, hora: string): string {
  return `Hola ${apodo}, nos falta un lector el ${dia.toLowerCase()} a las ${hora}. ¿Podrías ayudarnos a proclamar la Palabra? Dios te bendiga.`;
}

/**
 * ¿Alcanzan los lectores disponibles para una misa? Cuenta a quienes marcaron el día
 * y a quienes ya están asignados (por ejemplo, el lector de misa fija), sin repetir.
 */
export function faltanDisponibles(
  m: { cancelada: boolean; grupo?: string | null; lectores_requeridos: number },
  pueden: Iterable<string>,
  asignados: Iterable<string> = [],
): number {
  if (m.cancelada || m.grupo) return 0;
  const total = new Set([...pueden, ...asignados]).size;
  return Math.max(m.lectores_requeridos - total, 0);
}
