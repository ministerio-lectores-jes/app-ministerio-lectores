import { ZONA_PARROQUIA, localAUtc } from "./zona-horaria";

/** Fila de la tabla editable horario_misa. */
export interface HorarioMisa {
  id: string;
  dia_semana: number; // 0 = domingo
  hora: string; // "HH:MM" o "HH:MM:SS"
  lugar: string;
  lectores_requeridos: number;
  vigente_desde: string; // YYYY-MM-DD
  vigente_hasta: string | null;
  activo: boolean;
  /** Grupo que cubre las lecturas de esta misa (Pastoral Juvenil…); null = el ministerio. */
  grupo?: string | null;
}

export interface MisaGenerada {
  horario_id: string;
  fecha: string; // YYYY-MM-DD
  inicia_en: Date;
  lugar: string;
  lectores_requeridos: number;
  grupo: string | null;
}

const fechaIso = (anio: number, mes: number, dia: number) =>
  `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;

/**
 * Genera las misas de un mes a partir de los horarios vigentes.
 * Después la coordinación puede cambiar la hora o el lugar de una fecha
 * concreta en la tabla `misa` sin tocar el horario base.
 */
export function generarMisasDelMes(
  anio: number,
  mes: number,
  horarios: HorarioMisa[],
  zona: string = ZONA_PARROQUIA,
): MisaGenerada[] {
  const diasEnMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const resultado: MisaGenerada[] = [];

  for (let dia = 1; dia <= diasEnMes; dia++) {
    const fecha = fechaIso(anio, mes, dia);
    const diaSemana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();

    for (const h of horarios) {
      if (!h.activo || h.dia_semana !== diaSemana) continue;
      if (fecha < h.vigente_desde) continue;
      if (h.vigente_hasta && fecha > h.vigente_hasta) continue;

      const [hh, mm] = h.hora.split(":").map(Number);
      resultado.push({
        horario_id: h.id,
        fecha,
        inicia_en: localAUtc({ anio, mes, dia, hora: hh, minuto: mm }, zona),
        lugar: h.lugar,
        lectores_requeridos: h.lectores_requeridos,
        grupo: h.grupo ?? null,
      });
    }
  }

  return resultado.sort((a, b) => a.inicia_en.getTime() - b.inicia_en.getTime());
}

const DIAS_HORARIO = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

/** "Domingo 8:00 a. m. · Templo" para mostrar un horario en listas. */
export function nombreHorario(h: Pick<HorarioMisa, "dia_semana" | "hora" | "lugar">): string {
  const [hh, mm] = h.hora.split(":").map(Number);
  const sufijo = hh < 12 ? "a. m." : "p. m.";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${DIAS_HORARIO[h.dia_semana]} ${h12}:${String(mm).padStart(2, "0")} ${sufijo} · ${h.lugar}`;
}

export const MAX_NOMBRE_GRUPO = 60;

/** Limpia el nombre del grupo escrito en un formulario; vacío = la cubre el ministerio. */
export function leerGrupo(valor: FormDataEntryValue | null | undefined): string | null {
  const g = (valor?.toString() ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_NOMBRE_GRUPO);
  return g || null;
}
