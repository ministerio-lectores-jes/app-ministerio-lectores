import type { SupabaseClient } from "@supabase/supabase-js";
import { agruparPorMisa, nombreDeLectura, opcionesDeCita, type LecturaDia } from "./lecturas";
import { HORA_MISA_ANTICIPADA } from "./calendario";
import { fechaLocal, nombreDia } from "./disponibilidad";
import { domingoDePascua } from "./tiempo-liturgico";
import { ZONA_PARROQUIA, partesLocales } from "./zona-horaria";

/**
 * Liga cada misa con sus lecturas: cuáles usa, qué le toca a cada lector, qué
 * lecturas se hacen en la Vigilia Pascual y en qué misas va la Secuencia.
 */

export type LecturaMisa = Pick<LecturaDia, "fecha" | "misa" | "orden" | "tipo" | "cita" | "titulo" | "omitible">;

/** Un juego de lecturas: las de un día o las de una misa propia (Navidad tiene cuatro). */
export interface Juego { fecha: string; misa: string; lecturas: LecturaMisa[] }

export interface MisaConLecturas {
  inicia_en: string;
  lecturas_fecha?: string | null;
  lecturas_misa?: string | null;
}

const DIA_MS = 86_400_000;
const sumarDias = (fecha: string, n: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);

export const claveJuego = (j: Pick<Juego, "fecha" | "misa">) => `${j.fecha}|${j.misa}`;
export const esVigiliaPascual = (j: Juego) => j.lecturas.some((l) => l.tipo === "lectura");
export const etiquetaJuego = (j: Juego) =>
  `${nombreDia(j.fecha)}${j.misa ? ` · ${j.misa}` : ""} (${opcionesDeCita(j.lecturas[0].cita)[0]}…)`;

function juegosDe(lecturas: LecturaMisa[], fecha: string): Juego[] {
  return agruparPorMisa(lecturas.filter((l) => l.fecha === fecha)).map(([misa, lista]) => ({ fecha, misa, lecturas: lista }));
}

const delDia = (juegos: Juego[]) =>
  juegos.find((j) => j.misa === "Misa del día") ?? juegos.find((j) => !esVigiliaPascual(j)) ?? null;
const tieneSegunda = (j: Juego | null) => !!j?.lecturas.some((l) => l.tipo === "segunda");

/** Miércoles de Ceniza, Jueves y Viernes Santo: tienen dos lecturas, pero su víspera no se celebra como tal. */
function sinVispera(fecha: string): boolean {
  const dias = Math.round((Date.parse(`${fecha}T00:00:00Z`) - domingoDePascua(Number(fecha.slice(0, 4)))) / DIA_MS);
  return [-46, -3, -2].includes(dias);
}

/**
 * Qué lecturas usa una misa. Si nadie las eligió a mano, la app propone:
 * - las del día; el sábado por la tarde, las del domingo;
 * - el Sábado Santo por la noche, las de la Vigilia Pascual.
 * Cuando no se puede saber (víspera de Navidad o de una solemnidad) no adivina:
 * `elegir` queda en true y se pide elegirlas en Calendario.
 */
export function lecturasDeMisa(m: MisaConLecturas, lecturas: LecturaMisa[], zona: string = ZONA_PARROQUIA):
  { juego: Juego | null; opciones: Juego[]; elegir: boolean } {
  const fecha = fechaLocal(m.inicia_en, zona);
  const tarde = partesLocales(new Date(m.inicia_en), zona).hora >= HORA_MISA_ANTICIPADA;
  const propios = juegosDe(lecturas, fecha);
  const manana = tarde ? juegosDe(lecturas, sumarDias(fecha, 1)) : [];
  const opciones = [...propios, ...manana];
  const listo = (juego: Juego | null) => ({ juego, opciones, elegir: false });
  const preguntar = { juego: null, opciones, elegir: true };

  if (m.lecturas_fecha) {
    const elegido = opciones.find((j) => j.fecha === m.lecturas_fecha && j.misa === (m.lecturas_misa ?? ""));
    if (elegido) return listo(elegido);
  }
  if (!tarde) return listo(delDia(propios));

  const vigilia = propios.find(esVigiliaPascual);
  if (vigilia) return listo(vigilia);
  if (manana.some((j) => /vigilia|noche/i.test(j.misa))) return preguntar;

  const hoy = delDia(propios);
  const sabado = new Date(`${fecha}T00:00:00Z`).getUTCDay() === 6;
  if (sabado) return tieneSegunda(hoy) ? preguntar : listo(delDia(manana));
  const domingo = new Date(`${fecha}T00:00:00Z`).getUTCDay() === 0;
  if (!domingo && !tieneSegunda(hoy) && tieneSegunda(delDia(manana)) && !sinVispera(sumarDias(fecha, 1))) return preguntar;
  return listo(hoy);
}

const normal = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

export interface PuestoLectura { nombre: string; lectura_orden?: number | null }

/** La lectura que le corresponde a un puesto: por su liga o, si no la tiene, por su nombre. */
export function lecturaDePuesto(p: PuestoLectura, juego: Juego | null): LecturaMisa | null {
  if (!juego) return null;
  if (p.lectura_orden) return juego.lecturas.find((l) => l.orden === p.lectura_orden) ?? null;
  const nombre = normal(p.nombre);
  const igual = juego.lecturas.filter((l) => l.tipo !== "evangelio" && normal(nombreDeLectura(l)) === nombre);
  if (igual.length === 1) return igual[0];
  const tipo = (["primera", "salmo", "segunda", "secuencia", "epistola"] as const).find((t) => nombre.startsWith(t));
  const delTipo = juego.lecturas.filter((l) => l.tipo === tipo);
  return delTipo.length === 1 ? delTipo[0] : null;
}

/** En la Vigilia Pascual, el salmo que sigue a una lectura va con el mismo lector. */
export function salmoQueSigue(l: LecturaMisa, juego: Juego): LecturaMisa | null {
  if (l.tipo !== "lectura" && l.tipo !== "epistola") return null;
  const siguiente = juego.lecturas[juego.lecturas.indexOf(l) + 1];
  return siguiente?.tipo === "salmo" ? siguiente : null;
}

/** Lo que se le dice al lector de su lectura en el recordatorio de WhatsApp (un solo renglón). */
export function textoLectura(p: PuestoLectura, juego: Juego | null): string {
  const l = lecturaDePuesto(p, juego);
  if (!l || !juego) return "";
  const opciones = opcionesDeCita(l.cita);
  const salmo = salmoQueSigue(l, juego);
  const partes = [opciones.length > 1 ? `Hay ${opciones.length} opciones: ${opciones.join(" o bien ")}.` : `Cita: ${l.cita}.`];
  if (salmo) partes.push(`Le sigue el salmo: ${salmo.cita}.`);
  if (opciones.length > 1 || (salmo && opcionesDeCita(salmo.cita).length > 1)) {
    partes.push("Practica todas las opciones y, antes de la misa, pregunta al sacristán o al sacerdote cuál se eligió.");
  }
  return partes.join(" ").replace(/\s+/g, " ").replace(/\.\./g, ".");
}

/** Lecturas de la Vigilia Pascual que se asignan a un lector (los salmos van con su lectura). */
export const lecturasParaElegir = (j: Juego) => j.lecturas.filter((l) => l.tipo === "lectura" || l.tipo === "epistola");

/** Lo normal es leer al menos tres del Antiguo Testamento; por un motivo grave, dos. */
export const MIN_VIGILIA_NORMAL = 3;
export const MIN_VIGILIA = 2;

/** Lecturas que quedan según lo marcado; las que no se pueden quitar siempre van. null si son muy pocas. */
export function elegirVigilia(j: Juego, marcadas: Set<number>): LecturaMisa[] | null {
  const elegidas = lecturasParaElegir(j).filter((l) => !l.omitible || marcadas.has(l.orden));
  return elegidas.filter((l) => l.tipo === "lectura").length >= MIN_VIGILIA ? elegidas : null;
}

export const secuenciaDe = (j: Juego | null) => j?.lecturas.find((l) => l.tipo === "secuencia") ?? null;

export interface PuestoActual {
  id: string; orden: number; nombre: string; lectura_orden: number | null;
  persona_id: string | null; estado: string | null;
}
export interface FilaLectura { id: string | null; orden: number; nombre: string; lectura_orden: number | null }

/**
 * Compara los puestos que hay con las lecturas que se harán. Quien ya tenía una lectura
 * que sigue la conserva. La primera vez, los lectores ya asignados sin lectura propia
 * pasan a las que quedaron libres; después, quitar una lectura quita a su lector.
 */
export function planearLecturas(actuales: PuestoActual[], nuevas: { nombre: string; lectura_orden: number | null }[]):
  { filas: FilaLectura[]; quitados: PuestoActual[] } {
  const libres = new Set([...actuales].sort((a, b) => a.orden - b.orden));
  const usar = (p: PuestoActual | undefined) => { if (p) libres.delete(p); return p?.id ?? null; };
  const primeraVez = !actuales.some((p) => p.lectura_orden);
  const filas: FilaLectura[] = nuevas.map((n, i) => ({ id: null, orden: i + 1, ...n }));
  for (const f of filas) if (f.lectura_orden) f.id = usar([...libres].find((p) => p.lectura_orden === f.lectura_orden));
  for (const f of filas) f.id ??= usar([...libres].find((p) => !p.lectura_orden && normal(p.nombre) === normal(f.nombre)));
  if (primeraVez) for (const f of filas) f.id ??= usar([...libres].find((p) => p.persona_id));
  return { filas, quitados: [...libres].filter((p) => p.persona_id && p.estado !== "cancelada") };
}

/** Lecturas de un rango de fechas (inclusive), para ligarlas con sus misas. */
export async function cargarLecturas(db: SupabaseClient, desde: string, hasta: string): Promise<LecturaMisa[]> {
  const { data, error } = await db.from("lectura_dia").select("fecha, misa, orden, tipo, cita, titulo, omitible")
    .gte("fecha", desde).lte("fecha", hasta).order("fecha").order("orden");
  if (error) throw new Error(error.message);
  return (data ?? []) as LecturaMisa[];
}

/** Lecturas necesarias para estas misas: desde su primer día hasta el siguiente al último. */
export async function lecturasParaMisas(db: SupabaseClient, inicios: string[], zona: string = ZONA_PARROQUIA): Promise<LecturaMisa[]> {
  if (!inicios.length) return [];
  const fechas = inicios.map((i) => fechaLocal(i, zona)).sort();
  return cargarLecturas(db, fechas[0], sumarDias(fechas[fechas.length - 1], 1));
}
