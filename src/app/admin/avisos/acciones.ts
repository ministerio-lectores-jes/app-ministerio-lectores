"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { validarAviso, type ResultadoAviso } from "@/lib/avisos";

export type EstadoFormularioAviso = {
  errores?: Extract<ResultadoAviso, { ok: false }>["errores"];
  error?: string;
};

export async function guardarAviso(_previo: EstadoFormularioAviso, form: FormData): Promise<EstadoFormularioAviso> {
  const admin = await exigirAdministrador();
  const resultado = validarAviso(form);
  if (!resultado.ok) return { errores: resultado.errores };

  const id = form.get("id")?.toString() || undefined;
  const db = supabaseServidor();
  const { error } = id
    ? // Solo se puede editar mientras no haya salido.
      await db.from("aviso").update(resultado.datos).eq("id", id).is("enviado_en", null).eq("cancelado", false)
    : await db.from("aviso").insert({ ...resultado.datos, creado_por: admin.nombre });
  if (error) return { error: `No se pudo guardar: ${error.message}` };

  revalidatePath("/admin/avisos");
  redirect(`/admin/avisos?guardado=${encodeURIComponent(resultado.datos.titulo)}`);
}

export async function cancelarAviso(form: FormData) {
  await exigirAdministrador();
  const id = form.get("id")?.toString();
  if (!id) return;
  const db = supabaseServidor();
  await db.from("aviso").update({ cancelado: true }).eq("id", id).is("enviado_en", null);
  // Si ya empezó a salir, los que faltan ya no se envían.
  await db.from("aviso_envio").update({ estado: "omitido" }).eq("aviso_id", id).eq("estado", "pendiente");
  revalidatePath("/admin/avisos");
  redirect("/admin/avisos");
}
