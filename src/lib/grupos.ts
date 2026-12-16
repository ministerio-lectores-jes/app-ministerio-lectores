import { supabaseServidor } from "./supabase";

/** Ministerios de apoyo registrados y nombres de grupos ya usados (para sugerirlos al escribir y no repetir con otra ortografía). */
export async function gruposConocidos(): Promise<string[]> {
  const db = supabaseServidor();
  const [{ data: min }, { data: h }, { data: m }] = await Promise.all([
    db.from("ministerio_apoyo").select("nombre").eq("activo", true),
    db.from("horario_misa").select("grupo").not("grupo", "is", null),
    db.from("misa").select("grupo").not("grupo", "is", null).limit(500),
  ]);
  const nombres = new Set([
    ...(min ?? []).map((x) => x.nombre as string),
    ...[...(h ?? []), ...(m ?? [])].map((x) => x.grupo as string | null),
  ].filter((g): g is string => !!g));
  return [...nombres].sort((a, b) => a.localeCompare(b, "es"));
}
