import { ZONA_PARROQUIA, localAUtc } from "./zona-horaria";

/**
 * Cambio de horario de verano en Ciudad Juárez (sigue las fechas de EE. UU.).
 * En la parroquia, con el horario de verano la misa de 6:00 p. m. pasa a las
 * 7:00 p. m.; al volver al horario de invierno regresa a las 6:00 p. m.
 */
export type TipoCambio = "verano" | "invierno";

export interface CambioHorario {
  fecha: string; // YYYY-MM-DD, día en que cambia la hora
  tipo: TipoCambio;
  de: string; // "18:00"
  a: string; // "19:00"
}

export const HORA_INVIERNO = "18:00";
export const HORA_VERANO = "19:00";
/** Días antes del cambio en que la app empieza a avisar. */
export const DIAS_DE_AVISO = 30;

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Minutos de diferencia con UTC a mediodía local de ese día. */
function desfase(anio: number, mes: number, dia: number, zona: string) {
  const local = Date.UTC(anio, mes - 1, dia, 12, 0);
  return (local - localAUtc({ anio, mes, dia, hora: 12, minuto: 0 }, zona).getTime()) / 60000;
}

/** Los cambios de horario de un año, calculados con la zona horaria real. */
export function cambiosDelAnio(anio: number, zona: string = ZONA_PARROQUIA): CambioHorario[] {
  const cambios: CambioHorario[] = [];
  let previo = desfase(anio, 1, 1, zona);
  for (let d = new Date(Date.UTC(anio, 0, 2)); d.getUTCFullYear() === anio; d.setUTCDate(d.getUTCDate() + 1)) {
    const actual = desfase(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), zona);
    if (actual !== previo) {
      const verano = actual > previo;
      cambios.push({
        fecha: iso(d), tipo: verano ? "verano" : "invierno",
        de: verano ? HORA_INVIERNO : HORA_VERANO, a: verano ? HORA_VERANO : HORA_INVIERNO,
      });
    }
    previo = actual;
  }
  return cambios;
}

/** El cambio que viene dentro de los próximos `dias` días (incluye el mismo día), si hay. */
export function proximoCambio(hoy: string, dias = DIAS_DE_AVISO, zona: string = ZONA_PARROQUIA): CambioHorario | null {
  const anio = Number(hoy.slice(0, 4));
  const limite = new Date(Date.UTC(anio, Number(hoy.slice(5, 7)) - 1, Number(hoy.slice(8, 10)) + dias));
  const candidatos = [...cambiosDelAnio(anio, zona), ...cambiosDelAnio(anio + 1, zona)];
  return candidatos.find((c) => c.fecha >= hoy && c.fecha <= iso(limite)) ?? null;
}

/** Fecha en palabras, p. ej. "domingo 14 de marzo". */
export function fechaEnPalabras(fecha: string) {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString("es-MX", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long",
  }).replace(",", "");
}

const hora12 = (h: string) => (h === HORA_VERANO ? "7:00 p. m." : "6:00 p. m.");

/** Texto que la app propone para avisar a los lectores. */
export function textoAvisoCambio(c: CambioHorario) {
  const cuando = fechaEnPalabras(c.fecha);
  return {
    titulo: c.tipo === "verano" ? "Cambio a horario de verano" : "Cambio a horario de invierno",
    texto:
      `A partir del ${cuando} empieza el horario de ${c.tipo}. ` +
      `Las misas de las ${hora12(c.de)} (entre semana, sábado y domingo) pasan a las ${hora12(c.a)}. ` +
      `Si te toca leer en alguna de esas misas, llega con tiempo a la nueva hora. ¡Gracias!`,
  };
}
