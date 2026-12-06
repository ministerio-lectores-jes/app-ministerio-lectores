"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { validarIntegrante, type ResultadoValidacion } from "@/lib/integrantes";

export type EstadoFormulario = {
  errores?: Extract<ResultadoValidacion, { ok: false }>["errores"];
  error?: string;
};

export async function guardarIntegrante(_previo: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  await exigirAdministrador();

  const resultado = validarIntegrante(form);
  if (!resultado.ok) return { errores: resultado.errores };

  const id = form.get("id")?.toString() || undefined;
  const db = supabaseServidor();
  const { error } = id
    ? await db.from("persona").update(resultado.datos).eq("id", id)
    : await db.from("persona").insert(resultado.datos);

  if (error?.code === "23505") {
    return { errores: { celular: "Ya hay otro integrante registrado con ese celular." } };
  }
  if (error) return { error: `No se pudo guardar: ${error.message}` };

  revalidatePath("/admin/personas");
  redirect(`/admin/personas?guardado=${encodeURIComponent(resultado.datos.nombre)}`);
}
