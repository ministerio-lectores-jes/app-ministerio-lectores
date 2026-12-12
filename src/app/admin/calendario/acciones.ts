"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { leerAsignaciones } from "@/lib/calendario";
import { guardarPuestosDeMisa, llenarMisasFijas } from "@/lib/asignaciones-db";
import { leerMes, rangoDelMes } from "@/lib/disponibilidad";

const volver = (mes: string, extra = "") => redirect(`/admin/calendario?mes=${mes}${extra}`);

/** Guarda quién lee qué en una misa. */
export async function guardarAsignaciones(form: FormData) {
  await exigirAdministrador();
  const id = form.get("misa")?.toString() ?? "";
  const mes = form.get("mes")?.toString() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;

  const db = supabaseServidor();
  const { data: misa } = await db.from("misa").select("id, inicia_en, lectores_requeridos").eq("id", id).maybeSingle();
  if (!misa) return;

  const lectura = leerAsignaciones(form, misa.lectores_requeridos);
  if (!lectura.ok) volver(mes, `&error=repetido#misa-${id}`);
  if (lectura.ok) await guardarPuestosDeMisa(db, misa, lectura.filas);

  revalidatePath("/admin/calendario");
  volver(mes, `&guardada=${id}#misa-${id}`);
}

/** Pone a los lectores de misa fija en sus misas del mes. */
export async function asignarMisasFijas(form: FormData) {
  await exigirAdministrador();
  const m = leerMes(form.get("mes")?.toString());
  if (!m) return;
  const { desde, hasta } = rangoDelMes(m.anio, m.mes);
  const n = await llenarMisasFijas(supabaseServidor(), desde, hasta);
  revalidatePath("/admin/calendario");
  volver(form.get("mes")!.toString(), `&fijas=${n}`);
}
