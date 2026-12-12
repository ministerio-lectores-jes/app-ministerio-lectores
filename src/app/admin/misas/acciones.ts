"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";

export async function guardarHorario(formData: FormData) {
  await exigirAdministrador();
  const id = formData.get("id")?.toString() || undefined;
  const fila = {
    dia_semana: Number(formData.get("dia_semana")),
    hora: formData.get("hora")?.toString(),
    lugar: formData.get("lugar")?.toString() || "Templo",
    lectores_requeridos: Number(formData.get("lectores_requeridos") || 3),
    vigente_desde: formData.get("vigente_desde")?.toString() || new Date().toISOString().slice(0, 10),
    vigente_hasta: formData.get("vigente_hasta")?.toString() || null,
    activo: formData.get("activo") === "on",
  };
  const db = supabaseServidor();
  const { error } = id
    ? await db.from("horario_misa").update(fila).eq("id", id)
    : await db.from("horario_misa").insert(fila);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/misas");
}

/**
 * Borra un horario de misa (por ejemplo, si el párroco la suprime).
 * También borra las misas de ese horario ya programadas de hoy en adelante,
 * con sus lectores asignados y recordatorios. Las misas pasadas se conservan.
 */
export async function borrarHorario(formData: FormData) {
  await exigirAdministrador();
  const id = formData.get("id")?.toString();
  const dia = formData.get("dia")?.toString() ?? "0";
  if (!id) throw new Error("Falta el horario");
  const db = supabaseServidor();
  const { error: e1 } = await db.from("misa").delete().eq("horario_id", id).gte("inicia_en", new Date().toISOString());
  if (e1) throw new Error(e1.message);
  const { error: e2 } = await db.from("horario_misa").delete().eq("id", id);
  if (e2) throw new Error(e2.message);
  revalidatePath("/admin/misas");
  redirect(`/admin/misas?dia=${dia}&borrado=1`);
}
