import { esDomingo, fechaLocal, horaMisa, nombreDia, agruparPorDia } from "./disponibilidad";
import { ZONA_PARROQUIA, partesLocales } from "./zona-horaria";

/** Tipos de integrante que se pueden asignar a una misa. */
export const TIPOS_ASIGNABLES = ["lector_integrante", "lector_apoyo", "lector_misa_fija"] as const;

export const MAX_NOMBRE_PUESTO = 40;

/** Nombres que se proponen para los puestos de una misa con n lectores. */
export function nombresPuesto(n: number): string[] {
  const base = ["Primera lectura", "Salmo responsorial", "Segunda lectura"];
  return Array.from({ length: n }, (_, i) => base[i] ?? `Lectura ${i + 1}`);
}

export interface PersonaAsignable {
  id: string;
  tipo: string;
  misa_fija_horario_id: string | null;
  lee_entre_semana: boolean;
}

export interface MisaAsignable {
  horario_id: string | null;
  inicia_en: string;
  celebracion: { tipo?: string | null } | null;
  /** Si otro grupo cubre las lecturas, la misa no se le ofrece a nadie del ministerio. */
  grupo?: string | null;
}

/** ¿Es esta la misa fija de la persona? */
export function esSuMisaFija(p: PersonaAsignable, m: MisaAsignable): boolean {
  return p.tipo === "lector_misa_fija" && !!p.misa_fija_horario_id && p.misa_fija_horario_id === m.horario_id;
}

/**
 * ¿Se le puede ofrecer esta misa a la persona?
 * - Lectores del ministerio y de apoyo: cualquier misa.
 * - Lector de misa fija: su misa fija y, si también lee entre semana, las misas
 *   entre semana que no sean celebraciones especiales. Nunca domingos ni especiales.
 */
export function puedeOfrecerse(p: PersonaAsignable, m: MisaAsignable, zona: string = ZONA_PARROQUIA): boolean {
  if (m.grupo) return false;
  if (p.tipo !== "lector_misa_fija") return true;
  if (esSuMisaFija(p, m)) return true;
  if (!p.lee_entre_semana) return false;
  return !esDomingo(fechaLocal(m.inicia_en, zona)) && m.celebracion?.tipo !== "especial";
}

/** ¿A esta persona se le pide disponibilidad para esta misa? (su misa fija no, ya está asignada). */
export function pideDisponibilidad(p: PersonaAsignable, m: MisaAsignable): boolean {
  return !esSuMisaFija(p, m) && puedeOfrecerse(p, m);
}

export interface FilaAsignacion { orden: number; nombre: string; persona_id: string | null }

export type LecturaFormulario =
  | { ok: true; filas: FilaAsignacion[] }
  | { ok: false; error: string };

/** Lee los renglones (nombre_1, persona_1, …) del formulario de una misa. */
export function leerAsignaciones(form: FormData, n: number, prefijo = ""): LecturaFormulario {
  const propuestos = nombresPuesto(n);
  const filas: FilaAsignacion[] = [];
  const vistos = new Set<string>();
  for (let orden = 1; orden <= n; orden++) {
    const nombre = (form.get(`${prefijo}nombre_${orden}`)?.toString().trim().replace(/\s+/g, " ") || propuestos[orden - 1])
      .slice(0, MAX_NOMBRE_PUESTO);
    const persona = form.get(`${prefijo}persona_${orden}`)?.toString() ?? "";
    const persona_id = /^[0-9a-f-]{36}$/i.test(persona) ? persona : null;
    if (persona_id) {
      if (vistos.has(persona_id)) return { ok: false, error: "Una misma persona quedó dos veces en la misa." };
      vistos.add(persona_id);
    }
    filas.push({ orden, nombre, persona_id });
  }
  return { ok: true, filas };
}

export interface MisaConPuestos {
  id: string;
  horario_id: string | null;
  inicia_en: string;
  lectores_requeridos: number;
  cancelada: boolean;
  celebracion: { tipo?: string | null } | null;
  grupo?: string | null;
  puestos: { orden: number; persona_id: string | null }[];
}

/**
 * Qué lectores de misa fija hay que poner en qué misas: cada uno va a su misa,
 * en el primer puesto libre, si todavía no está en ella y hay lugar.
 */
export function asignacionesMisaFija(
  misas: MisaConPuestos[],
  personas: PersonaAsignable[],
): { misa_id: string; orden: number; persona_id: string }[] {
  const resultado: { misa_id: string; orden: number; persona_id: string }[] = [];
  for (const m of misas) {
    if (m.cancelada || m.grupo) continue;
    const ocupados = new Map(m.puestos.filter((p) => p.persona_id).map((p) => [p.orden, p.persona_id!]));
    const presentes = new Set(ocupados.values());
    for (const p of personas) {
      if (!esSuMisaFija(p, m) || presentes.has(p.id)) continue;
      let orden = 1;
      while (orden <= m.lectores_requeridos && ocupados.has(orden)) orden++;
      if (orden > m.lectores_requeridos) break;
      ocupados.set(orden, p.id);
      presentes.add(p.id);
      resultado.push({ misa_id: m.id, orden, persona_id: p.id });
    }
  }
  return resultado;
}

export interface MisaParaTexto {
  inicia_en: string;
  lugar: string;
  cancelada: boolean;
  celebracion: { nombre?: string | null } | null;
  grupo?: string | null;
  puestos: { orden: number; nombre: string; apodo: string | null }[];
}

/** Texto del calendario del mes listo para pegar en WhatsApp. */
export function textoCalendario(titulo: string, misas: MisaParaTexto[], zona: string = ZONA_PARROQUIA): string {
  const lineas = [`*Calendario de lectores · ${titulo}*`];
  for (const [fecha, delDia] of agruparPorDia(misas.filter((m) => !m.cancelada), zona)) {
    const dia = nombreDia(fecha);
    const especial = delDia.map((m) => m.celebracion?.nombre).find((n) => n && n !== dia);
    lineas.push("", `*${dia}*${especial ? ` · ${especial}` : ""}`);
    for (const m of delDia) {
      lineas.push(`${horaMisa(m.inicia_en, zona)} · ${m.lugar}`);
      if (m.grupo) {
        lineas.push(`  • Lecturas: ${m.grupo}`);
        continue;
      }
      for (const p of [...m.puestos].sort((a, b) => a.orden - b.orden)) {
        lineas.push(`  • ${p.nombre}: ${p.apodo ?? "(por asignar)"}`);
      }
    }
  }
  return lineas.join("\n");
}

/** Cuántos lectores le faltan a una misa (quien dijo "No podré" cuenta como faltante). */
export function faltanEnMisa(m: {
  cancelada: boolean; grupo?: string | null; lectores_requeridos: number; puestos: { orden: number; persona_id: string | null; estado?: string | null }[];
}): number {
  if (m.cancelada || m.grupo) return 0;
  const cubiertos = m.puestos.filter((p) => p.orden <= m.lectores_requeridos && p.persona_id && p.estado !== "cancelada").length;
  return Math.max(m.lectores_requeridos - cubiertos, 0);
}

/**
 * Celdas del calendario del mes, semanas de domingo a sábado.
 * null = hueco antes del día 1 o después del último día.
 */
export function celdasDelMes(anio: number, mes: number): (string | null)[] {
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const inicio = new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay();
  const celdas: (string | null)[] = Array(inicio).fill(null);
  for (let d = 1; d <= dias; d++) celdas.push(`${anio}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  while (celdas.length % 7) celdas.push(null);
  return celdas;
}

/** El siguiente día (después de `actual`) al que le faltan lectores; si no hay, el primero pendiente del mes. */
export function siguientePendiente(faltanPorDia: Map<string, number>, actual: string | null): string | null {
  const pendientes = [...faltanPorDia.entries()].filter(([, f]) => f > 0).map(([d]) => d).sort();
  return pendientes.find((d) => actual === null || d > actual) ?? pendientes.find((d) => d !== actual) ?? null;
}

/** Cuántas veces lee cada quien en el mes, de más a menos (empates por nombre). */
export function vecesPorLector(misas: MisaParaTexto[]): [string, number][] {
  const veces = new Map<string, number>();
  for (const m of misas) {
    if (m.cancelada || m.grupo) continue;
    for (const p of m.puestos) if (p.apodo) veces.set(p.apodo, (veces.get(p.apodo) ?? 0) + 1);
  }
  return [...veces.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
}

/** Hora local desde la que una misa de sábado cuenta como misa anticipada del domingo. */
export const HORA_MISA_ANTICIPADA = 17;

/**
 * ¿Va en el reporte de "domingos y fiestas"? Misas del domingo, la misa vespertina
 * del sábado (anticipada) y las de celebraciones especiales o solemnidades.
 */
export function esDomingoOFiesta(
  m: { inicia_en: string; celebracion: { tipo?: string | null } | null },
  zona: string = ZONA_PARROQUIA,
): boolean {
  if (m.celebracion?.tipo === "especial" || m.celebracion?.tipo === "solemnidad") return true;
  const fecha = fechaLocal(m.inicia_en, zona);
  if (esDomingo(fecha)) return true;
  const [a, mes, d] = fecha.split("-").map(Number);
  const esSabado = new Date(Date.UTC(a, mes - 1, d)).getUTCDay() === 6;
  return esSabado && partesLocales(new Date(m.inicia_en), zona).hora >= HORA_MISA_ANTICIPADA;
}

/** Nombre corto del puesto para las columnas del reporte ("1a", "Salmo", "2a"…). */
export function nombreCortoPuesto(nombre: string, orden: number): string {
  const n = nombre.toLowerCase();
  if (n.startsWith("primera")) return "1a";
  if (n.startsWith("salmo")) return "Salmo";
  if (n.startsWith("segunda")) return "2a";
  return nombre.length <= 14 ? nombre : `Lectura ${orden}`;
}
