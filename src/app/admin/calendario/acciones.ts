"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { leerAsignaciones, type FilaAsignacion } from "@/lib/calendario";
import { guardarPuestosDeMisa, llenarMisasFijas } from "@/lib/asignaciones-db";
import { leerMes, rangoDelMes } from "@/lib/disponibilidad";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const volver = (mes: string, extra = "") => redirect(`/admin/calendario?mes=${mes}${extra}`);

/** Guarda quién lee qué en todas las misas de un día. */
export async function guardarDia(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const dia = form.get("dia")?.toString() ?? "";
  const despues = form.get("despues")?.toString() ?? "";
  const irSiguiente = form.get("ir") === "siguiente" && FECHA.test(despues);
  const ids = form.getAll("misa").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!FECHA.test(dia) || ids.length === 0) volver(mes);

  const db = supabaseServidor();
  const { data: misas } = await db.from("misa").select("id, inicia_en, lectores_requeridos").in("id", ids);

  // Primero se revisan todas; si alguna tiene a alguien repetido, no se guarda nada.
  const porGuardar: { misa: { id: string; inicia_en: string }; filas: FilaAsignacion[] }[] = [];
  for (const misa of misas ?? []) {
    const lectura = leerAsignaciones(form, misa.lectores_requeridos, `${misa.id}:`);
    if (!lectura.ok) volver(mes, `&dia=${dia}&error=repetido`);
    if (lectura.ok) porGuardar.push({ misa, filas: lectura.filas });
  }
  for (const x of porGuardar) await guardarPuestosDeMisa(db, x.misa, x.filas);

  revalidatePath("/admin/calendario");
  volver(mes, irSiguiente ? `&dia=${despues}&guardado=${dia}` : `&dia=${dia}&guardado=${dia}`);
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
