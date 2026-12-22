import type { SupabaseClient } from "@supabase/supabase-js";

export type TipoLectura = "primera" | "salmo" | "segunda" | "secuencia" | "lectura" | "epistola" | "evangelio";

export const NOMBRE_LECTURA: Record<TipoLectura, string> = {
  primera: "Primera lectura",
  salmo: "Salmo responsorial",
  segunda: "Segunda lectura",
  secuencia: "Secuencia",
  lectura: "Lectura", // las del Antiguo Testamento en la Vigilia Pascual; su número va en "titulo"
  epistola: "Epístola",
  evangelio: "Evangelio",
};

export const MAX_CITA = 250;

/** Nombre que se muestra: el propio ("Tercera lectura", "Procesión") o el del tipo. */
export const nombreDeLectura = (l: { tipo: TipoLectura; titulo?: string | null }) => l.titulo || NOMBRE_LECTURA[l.tipo];

/** Las opciones de una cita: "Isaías 42 o bien Isaías 55" → ["Isaías 42", "Isaías 55"]. */
export const opcionesDeCita = (cita: string): string[] => cita.split(/\s+o bien\s+/i).map((c) => c.trim()).filter(Boolean);

export const NOMBRE_COLOR: Record<string, string> = {
  morado: "Morado", rosa: "Rosa", blanco: "Blanco", verde: "Verde", rojo: "Rojo",
};

export interface DiaLiturgico {
  fecha: string;
  nombre: string;
  color: string;
  santoral?: string | null;
}

export interface LecturaDia {
  id: string;
  fecha: string;
  misa: string;
  orden: number;
  tipo: TipoLectura;
  titulo?: string | null;
  /** Una o varias citas separadas por " o bien ". */
  cita: string;
  /** El sacerdote puede quitarla (Vigilia Pascual) o es opcional (algunas secuencias). */
  omitible?: boolean;
  texto: string | null;
  revisado: boolean;
}

/** Orden de las misas propias de Navidad. */
const ORDEN_MISAS = ["", "Misa de la vigilia", "Misa de la noche", "Misa de la aurora", "Misa del día"];
const posMisa = (m: string) => (ORDEN_MISAS.includes(m) ? ORDEN_MISAS.indexOf(m) : ORDEN_MISAS.length);

/** Agrupa las lecturas de un día por misa (Navidad tiene cuatro misas propias). */
export function agruparPorMisa<T extends Pick<LecturaDia, "misa" | "orden">>(lecturas: T[]): [string, T[]][] {
  const grupos = new Map<string, T[]>();
  const ordenadas = [...lecturas].sort((a, b) => posMisa(a.misa) - posMisa(b.misa) || a.orden - b.orden);
  for (const l of ordenadas) grupos.set(l.misa, [...(grupos.get(l.misa) ?? []), l]);
  return [...grupos.entries()];
}

/** Resumen corto de citas, p. ej. "Isaías 11, 1-10 · Salmo 71 · Lucas 10, 21-24". */
export function resumenCitas(lecturas: Pick<LecturaDia, "cita" | "orden" | "misa">[]): string {
  const grupos = agruparPorMisa(lecturas);
  // En Navidad se muestra la misa del día; en los demás días hay una sola.
  const elegido = grupos.find(([m]) => m === "Misa del día") ?? grupos[0];
  return elegido ? elegido[1].map((l) => l.cita).join(" · ") : "";
}

/** ¿Se puede mandar el texto completo a los lectores? (apagado hasta tener permiso de la editorial). */
export async function enviarTextoCompleto(db: SupabaseClient): Promise<boolean> {
  const { data } = await db.from("ajuste").select("valor").eq("clave", "enviar_texto_completo").maybeSingle();
  return data?.valor === true;
}

/** Desde este día del mes se recuerda subir el misal del mes siguiente. */
export const DIA_AVISO_MISAL = 20;

/** Mes cuyo misal toca pedir hoy (hoy = "AAAA-MM-DD"), o null si todavía no es día de avisar. */
export function misalPorPedir(hoy: string, dia = DIA_AVISO_MISAL): { anio: number; mes: number; desde: string; hasta: string } | null {
  const [a, m, d] = hoy.split("-").map(Number);
  if (d < dia) return null;
  const anio = m === 12 ? a + 1 : a;
  const mes = m === 12 ? 1 : m + 1;
  const sig = mes === 12 ? `${anio + 1}-01` : `${anio}-${String(mes + 1).padStart(2, "0")}`;
  return { anio, mes, desde: `${anio}-${String(mes).padStart(2, "0")}-01`, hasta: `${sig}-01` };
}
