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

/**
 * Calcula cuándo enviar los dos recordatorios de una misa:
 * - 15 horas antes. Si cae en horario de silencio, se manda a las 9:00 p. m.
 *   del día anterior a la misa.
 * - 1 hora antes. Siempre se envía (es el aviso inmediato), aunque caiga temprano.
 */
export function calcularRecordatorios(
  iniciaEn: Date,
  reglas: ReglasRecordatorio = REGLAS_POR_DEFECTO,
  zona: string = ZONA_PARROQUIA,
): RecordatorioProgramado[] {
  let previo15 = new Date(iniciaEn.getTime() - 15 * HORA_MS);
  let ajustado = false;

  if (enSilencio(partesLocales(previo15, zona).hora, reglas)) {
    const diaMisa = partesLocales(iniciaEn, zona);
    const anterior = diaAnterior(diaMisa);
    previo15 = localAUtc({ ...anterior, hora: reglas.horaAlternativa, minuto: 0 }, zona);
    ajustado = true;
  }

  return [
    { tipo: "previo_15h", programadoPara: previo15, ajustadoPorSilencio: ajustado },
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
