import { supabaseServidor } from "@/lib/supabase";

/** Personas activas que aceptan mensajes y avisos, contadas por tipo de integrante. */
export async function contarDestinatarios(): Promise<Record<string, number>> {
  const { data } = await supabaseServidor()
    .from("persona")
    .select("tipo")
    .eq("activo", true)
    .eq("acepta_mensajes", true)
    .eq("recibe_avisos", true);
  const conteo: Record<string, number> = {};
  for (const p of data ?? []) conteo[p.tipo] = (conteo[p.tipo] ?? 0) + 1;
  return conteo;
}
