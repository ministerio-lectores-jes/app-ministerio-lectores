/**
 * Utilidades de zona horaria sin dependencias externas.
 * Ciudad Juárez usa America/Ciudad_Juarez (sigue el horario de verano de EE. UU.),
 * así que todas las conversiones pasan por Intl para respetar los cambios de hora.
 */

export const ZONA_PARROQUIA = process.env.APP_TIMEZONE ?? "America/Ciudad_Juarez";

export interface PartesLocales {
  anio: number;
  mes: number; // 1-12
  dia: number;
  hora: number; // 0-23
  minuto: number;
}

export function partesLocales(fecha: Date, zona: string = ZONA_PARROQUIA): PartesLocales {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(fmt.formatToParts(fecha).map((x) => [x.type, x.value]));
  return {
    anio: Number(p.year),
    mes: Number(p.month),
    dia: Number(p.day),
    hora: Number(p.hour),
    minuto: Number(p.minute),
  };
}

/** Convierte una hora "de reloj" en la zona dada a un instante UTC. */
export function localAUtc(partes: PartesLocales, zona: string = ZONA_PARROQUIA): Date {
  const comoUtc = Date.UTC(partes.anio, partes.mes - 1, partes.dia, partes.hora, partes.minuto);
  // Dos pasadas bastan para converger incluso cerca de un cambio de horario.
  let instante = comoUtc;
  for (let i = 0; i < 2; i++) {
    const p = partesLocales(new Date(instante), zona);
    const leido = Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto);
    instante += comoUtc - leido;
  }
  return new Date(instante);
}

/** Resta días de calendario a una fecha local (maneja fin de mes/año). */
export function diaAnterior(partes: PartesLocales): PartesLocales {
  const d = new Date(Date.UTC(partes.anio, partes.mes - 1, partes.dia - 1));
  return { ...partes, anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}
