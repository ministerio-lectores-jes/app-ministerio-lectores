import { supabaseServidor } from "@/lib/supabase";
import { nombreHorario, type HorarioMisa } from "@/lib/horarios";

/** Horarios activos para elegir la misa fija de un lector. */
export async function opcionesHorario(): Promise<{ id: string; nombre: string }[]> {
  const { data } = await supabaseServidor()
    .from("horario_misa").select("*").eq("activo", true).order("dia_semana").order("hora");
  return ((data ?? []) as HorarioMisa[]).map((h) => ({ id: h.id, nombre: nombreHorario(h) }));
}
