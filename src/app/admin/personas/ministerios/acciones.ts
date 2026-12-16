"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { validarMinisterio, type ValidacionMinisterio } from "@/lib/ministerios";

export type EstadoMinisterio = {
  errores?: Extract<ValidacionMinisterio, { ok: false }>["errores"];
  error?: string;
};

export async function guardarMinisterio(_previo: EstadoMinisterio, form: FormData): Promise<EstadoMinisterio> {
  await exigirAdministrador();
  const r = validarMinisterio(form);
  if (!r.ok) return { errores: r.errores };

  const id = form.get("id")?.toString() || undefined;
  const db = supabaseServidor();
  let anterior: string | null = null;
  if (id) {
    const { data } = await db.from("ministerio_apoyo").select("nombre").eq("id", id).maybeSingle();
    anterior = data?.nombre ?? null;
  }
  const { error } = id
    ? await db.from("ministerio_apoyo").update(r.datos).eq("id", id)
    : await db.from("ministerio_apoyo").insert(r.datos);
  if (error?.code === "23505") return { errores: { nombre: "Ya hay un ministerio de apoyo con ese nombre." } };
  if (error) return { error: `No se pudo guardar: ${error.message}` };

  // Si cambió el nombre, las misas y horarios que ya lo tenían siguen ligados al grupo.
  if (anterior && anterior !== r.datos.nombre) {
    await Promise.all([
      db.from("horario_misa").update({ grupo: r.datos.nombre }).eq("grupo", anterior),
      db.from("misa").update({ grupo: r.datos.nombre }).eq("grupo", anterior),
    ]);
  }
  revalidatePath("/admin/personas");
  redirect(`/admin/personas?guardado=${encodeURIComponent(r.datos.nombre)}#ministerios`);
}
