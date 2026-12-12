import type { SupabaseClient } from "@supabase/supabase-js";

export type TipoLectura = "primera" | "salmo" | "segunda" | "evangelio";

export const NOMBRE_LECTURA: Record<TipoLectura, string> = {
  primera: "Primera lectura",
  salmo: "Salmo responsorial",
  segunda: "Segunda lectura",
  evangelio: "Evangelio",
};

export const NOMBRE_COLOR: Record<string, string> = {
  morado: "Morado", rosa: "Rosa", blanco: "Blanco", verde: "Verde", rojo: "Rojo",
};

export interface DiaLiturgico {
  fecha: string;
  nombre: string;
  color: string;
}

export interface LecturaDia {
  id: string;
  fecha: string;
  misa: string;
  orden: number;
  tipo: TipoLectura;
  cita: string;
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
