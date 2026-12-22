"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { MAX_CITA } from "@/lib/lecturas";

/** Guarda la cita y el texto de una lectura y la marca como revisada. */
export async function guardarLectura(form: FormData) {
  await exigirAdministrador();
  const id = form.get("id")?.toString();
  const fecha = form.get("fecha")?.toString() ?? "";
  const cita = form.get("cita")?.toString().trim() ?? "";
  const texto = form.get("texto")?.toString().replace(/\r\n/g, "\n").trim() ?? "";
  if (!id || !cita) throw new Error("Falta la cita");
  const { error } = await supabaseServidor().from("lectura_dia")
    .update({ cita: cita.slice(0, MAX_CITA), texto: texto || null, revisado: true }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/lecturas");
  redirect(`/admin/lecturas?dia=${fecha}&guardado=${id}#l-${id}`);
}

/** Prende o apaga el envío del texto completo a los lectores. */
export async function cambiarTextoCompleto(form: FormData) {
  await exigirAdministrador();
  const valor = form.get("valor") === "1";
  const dia = form.get("dia")?.toString() ?? "";
  const { error } = await supabaseServidor().from("ajuste")
    .upsert({ clave: "enviar_texto_completo", valor }, { onConflict: "clave" });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/lecturas");
  redirect(`/admin/lecturas${dia ? `?dia=${dia}` : ""}`);
}

/** Guarda el santoral de un día (como viene en el calendario del misal). */
export async function guardarSantoral(form: FormData) {
  await exigirAdministrador();
  const fecha = form.get("fecha")?.toString() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error("Fecha inválida");
  const santoral = form.get("santoral")?.toString().trim().slice(0, 120) ?? "";
  const { error } = await supabaseServidor().from("dia_liturgico")
    .update({ santoral: santoral || null }).eq("fecha", fecha);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/lecturas");
  redirect(`/admin/lecturas?dia=${fecha}&guardado=santoral`);
}
