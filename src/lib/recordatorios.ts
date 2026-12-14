import { ZONA_PARROQUIA, diaAnterior, localAUtc, partesLocales } from "./zona-horaria";

export type TipoRecordatorio = "previo_15h" | "previo_1h";

export interface ReglasRecordatorio {
  /** Hora local a partir de la cual no se envían avisos (inclusive). */
  silencioDesde: number; // 22 = 10:00 p. m.
  /** Hora local en que termina el silencio (exclusive). */
  silencioHasta: number; // 7 = 7:00 a. m.
  /** Hora local a la que se manda el aviso si cae en silencio (día anterior a la misa). */
  horaAlternativa: number; // 21 = 9:00 p. m.
}

export const REGLAS_POR_DEFECTO: ReglasRecordatorio = {
  silencioDesde: 22,
  silencioHasta: 7,
  horaAlternativa: 21,
};

const HORA_MS = 60 * 60 * 1000;

export function enSilencio(hora: number, reglas: ReglasRecordatorio = REGLAS_POR_DEFECTO): boolean {
  return reglas.silencioDesde > reglas.silencioHasta
    ? hora >= reglas.silencioDesde || hora < reglas.silencioHasta
    : hora >= reglas.silencioDesde && hora < reglas.silencioHasta;
}

export interface RecordatorioProgramado {
  tipo: TipoRecordatorio;
  programadoPara: Date;
  ajustadoPorSilencio: boolean;
}

/** Horas antes de la misa del primer recordatorio. */
export const HORAS_PRIMER_RECORDATORIO = 24;

/**
 * Calcula cuándo enviar los dos recordatorios de una misa:
 * - 24 horas antes. Si cae en horario de silencio, se adelanta a las 9:00 p. m.
 *   anteriores (por ejemplo, misa de 6:00 a. m. → 9:00 p. m. de dos días antes).
 *   En la base de datos este tipo se sigue llamando "previo_15h" (nombre histórico).
 * - 1 hora antes. Siempre se envía (es el aviso inmediato), aunque caiga temprano.
 */
export function calcularRecordatorios(
  iniciaEn: Date,
  reglas: ReglasRecordatorio = REGLAS_POR_DEFECTO,
  zona: string = ZONA_PARROQUIA,
): RecordatorioProgramado[] {
  let previo = new Date(iniciaEn.getTime() - HORAS_PRIMER_RECORDATORIO * HORA_MS);
  let ajustado = false;

  const partes = partesLocales(previo, zona);
  if (enSilencio(partes.hora, reglas)) {
    // Antes de medianoche (10 p. m. a 11:59 p. m.) se adelanta al mismo día;
    // de madrugada, a las 9:00 p. m. del día anterior.
    const dia = partes.hora >= reglas.silencioDesde ? partes : diaAnterior(partes);
    previo = localAUtc({ ...dia, hora: reglas.horaAlternativa, minuto: 0 }, zona);
    ajustado = true;
  }

  return [
    { tipo: "previo_15h", programadoPara: previo, ajustadoPorSilencio: ajustado },
    {
      tipo: "previo_1h",
      programadoPara: new Date(iniciaEn.getTime() - HORA_MS),
      ajustadoPorSilencio: false,
    },
  ];
}

/**
 * Decide qué hacer con un recordatorio pendiente al momento de revisarlo.
 * Si la asignación se hizo tarde y la hora ya pasó, se envía de inmediato
 * mientras la misa no haya empezado; si ya empezó, se omite.
 */
export function accionPendiente(
  programadoPara: Date,
  iniciaEn: Date,
  ahora: Date,
): "esperar" | "enviar" | "omitir" {
  if (ahora >= iniciaEn) return "omitir";
  if (ahora >= programadoPara) return "enviar";
  return "esperar";
}
