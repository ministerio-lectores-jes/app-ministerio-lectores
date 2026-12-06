"use server";

import { revalidatePath } from "next/cache";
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
