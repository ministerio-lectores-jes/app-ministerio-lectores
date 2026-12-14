"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { calcularRecordatorios } from "@/lib/recordatorios";
import { cambiosDelAnio } from "@/lib/cambio-horario";
import { ZONA_PARROQUIA, localAUtc, partesLocales } from "@/lib/zona-horaria";
import type { HorarioMisa } from "@/lib/horarios";

const diaAntes = (fecha: string) => {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10);
};

/**
 * Cambia la misa de 6:00 p. m. a 7:00 p. m. (o al revés) a partir del día del
 * cambio de horario: cierra el horario viejo el día anterior, crea el nuevo y
 * mueve las misas ya generadas desde esa fecha, con sus recordatorios.
 */
export async function aplicarCambioDeHorario(form: FormData) {
  await exigirAdministrador();
  const fecha = form.get("fecha")?.toString() ?? "";
  const cambio = cambiosDelAnio(Number(fecha.slice(0, 4))).find((c) => c.fecha === fecha);
  if (!cambio) throw new Error("Fecha de cambio no válida");
  const [ha, ma] = cambio.a.split(":").map(Number);

  const db = supabaseServidor();
  const { data, error } = await db.from("horario_misa").select("*").eq("activo", true).eq("hora", `${cambio.de}:00`);
  if (error) throw new Error(error.message);
  // Todas las misas de esa hora, cualquier día (entre semana, sábado y domingo).
  const viejos = ((data ?? []) as HorarioMisa[]).filter((h) => !h.vigente_hasta || h.vigente_hasta >= fecha);

  const desde = localAUtc({ anio: +fecha.slice(0, 4), mes: +fecha.slice(5, 7), dia: +fecha.slice(8, 10), hora: 0, minuto: 0 });
  let movidas = 0;

  for (const h of viejos) {
    let nuevoId = h.id;
    if (h.vigente_desde >= fecha) {
      const { error: e } = await db.from("horario_misa").update({ hora: cambio.a }).eq("id", h.id);
      if (e) throw new Error(e.message);
    } else {
      const { error: e1 } = await db.from("horario_misa").update({ vigente_hasta: diaAntes(fecha) }).eq("id", h.id);
      if (e1) throw new Error(e1.message);
      const { data: nuevo, error: e2 } = await db.from("horario_misa").insert({
        dia_semana: h.dia_semana, hora: cambio.a, lugar: h.lugar, lectores_requeridos: h.lectores_requeridos,
        vigente_desde: fecha, vigente_hasta: h.vigente_hasta, activo: true, grupo: h.grupo ?? null,
      }).select("id").single();
      if (e2) throw new Error(e2.message);
      nuevoId = nuevo.id;
    }

    // Misas de ese horario ya generadas a partir del cambio.
    const { data: misas, error: e3 } = await db.from("misa")
      .select("id, inicia_en, puesto(asignacion(id, recordatorio(id, tipo, estado)))")
      .eq("horario_id", h.id).gte("inicia_en", desde.toISOString());
    if (e3) throw new Error(e3.message);
    for (const m of misas ?? []) {
      const p = partesLocales(new Date(m.inicia_en), ZONA_PARROQUIA);
      const nueva = localAUtc({ ...p, hora: ha, minuto: ma });
      const { error: e4 } = await db.from("misa")
        .update({ inicia_en: nueva.toISOString(), horario_id: nuevoId }).eq("id", m.id);
      if (e4?.code === "23505") continue; // ya existe una misa a esa hora en ese lugar
      if (e4) throw new Error(e4.message);
      movidas++;
      const nuevos = calcularRecordatorios(nueva);
      for (const puesto of (m.puesto ?? []) as { asignacion: unknown }[]) {
        const asignaciones = (Array.isArray(puesto.asignacion) ? puesto.asignacion : [puesto.asignacion]).filter(Boolean) as
          { recordatorio: { id: string; tipo: string; estado: string }[] }[];
        for (const a of asignaciones) {
          for (const r of a.recordatorio ?? []) {
            const calc = nuevos.find((n) => n.tipo === r.tipo);
            if (r.estado !== "pendiente" || !calc) continue;
            await db.from("recordatorio").update({ programado_para: calc.programadoPara.toISOString() }).eq("id", r.id);
          }
        }
      }
    }
  }

  revalidatePath("/admin", "layout");
  redirect(`/admin/misas?cambio=${viejos.length}-${movidas}`);
}
