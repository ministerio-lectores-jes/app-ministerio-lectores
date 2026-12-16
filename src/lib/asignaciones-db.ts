import type { SupabaseClient } from "@supabase/supabase-js";
import {
  asignacionesMisaFija, nombresPuesto, type FilaAsignacion, type MisaConPuestos, type PersonaAsignable,
} from "./calendario";
import { calcularRecordatorios } from "./recordatorios";

interface PuestoGuardado {
  id: string;
  orden: number;
  nombre: string;
  asignacion: { id: string; persona_id: string } | { id: string; persona_id: string }[] | null;
}

/** PostgREST puede devolver la asignación (1 a 1) como objeto o como lista. */
export const unaAsignacion = <T>(a: T | T[] | null | undefined): T | null => (Array.isArray(a) ? a[0] ?? null : a ?? null);

/** Crea la asignación y sus dos recordatorios (24 h y 1 h antes). */
async function asignar(db: SupabaseClient, puestoId: string, personaId: string, iniciaEn: string) {
  const { data, error } = await db.from("asignacion")
    .insert({ puesto_id: puestoId, persona_id: personaId }).select("id").single();
  if (error) throw new Error(error.message);
  const recordatorios = calcularRecordatorios(new Date(iniciaEn)).map((r) => ({
    asignacion_id: data.id, tipo: r.tipo, programado_para: r.programadoPara.toISOString(),
  }));
  const { error: e2 } = await db.from("recordatorio").insert(recordatorios);
  if (e2) throw new Error(e2.message);
}

/**
 * Guarda los puestos de una misa tal como quedaron en el formulario.
 * Solo toca las asignaciones que cambiaron: si la persona sigue igual se
 * conserva su confirmación; si cambia, se crea una nueva con sus recordatorios.
 */
export async function guardarPuestosDeMisa(
  db: SupabaseClient,
  misa: { id: string; inicia_en: string },
  filas: FilaAsignacion[],
) {
  const n = filas.length;
  const { error: e0 } = await db.from("puesto").delete().eq("misa_id", misa.id).gt("orden", n);
  if (e0) throw new Error(e0.message);

  const { data: puestos, error } = await db.from("puesto")
    .upsert(filas.map((f) => ({ misa_id: misa.id, orden: f.orden, nombre: f.nombre })), { onConflict: "misa_id,orden" })
    .select("id, orden, nombre, asignacion ( id, persona_id )");
  if (error) throw new Error(error.message);

  const porOrden = new Map(((puestos ?? []) as PuestoGuardado[]).map((p) => [p.orden, p]));

  // Primero se quitan las que cambian (por si alguien pasa de un puesto a otro).
  const nuevas: { puestoId: string; personaId: string }[] = [];
  for (const f of filas) {
    const p = porOrden.get(f.orden);
    if (!p) continue;
    const actual = unaAsignacion(p.asignacion);
    if (actual?.persona_id === f.persona_id) continue;
    if (actual) {
      const { error: e } = await db.from("asignacion").delete().eq("id", actual.id);
      if (e) throw new Error(e.message);
    }
    if (f.persona_id) nuevas.push({ puestoId: p.id, personaId: f.persona_id });
  }
  for (const x of nuevas) await asignar(db, x.puestoId, x.personaId, misa.inicia_en);
}

/** Pone a cada lector de misa fija en su misa, en las misas del rango que aún no lo tengan. */
export async function llenarMisasFijas(db: SupabaseClient, desde: Date, hasta: Date): Promise<number> {
  const { data: personas, error } = await db.from("persona")
    .select("id, tipo, misa_fija_horario_id, lee_entre_semana")
    .eq("activo", true).eq("tipo", "lector_misa_fija").not("misa_fija_horario_id", "is", null);
  if (error) throw new Error(error.message);
  if (!personas?.length) return 0;

  const horarios = [...new Set(personas.map((p) => p.misa_fija_horario_id as string))];
  const { data: misas, error: e2 } = await db.from("misa")
    .select("id, horario_id, inicia_en, lectores_requeridos, cancelada, grupo, puesto ( id, orden, nombre, asignacion ( id, persona_id ) )")
    .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString())
    .in("horario_id", horarios);
  if (e2) throw new Error(e2.message);

  const lista: (MisaConPuestos & { puesto: PuestoGuardado[] })[] = (misas ?? []).map((m: any) => ({
    ...m,
    celebracion: null,
    puestos: (m.puesto as PuestoGuardado[]).map((p) => ({ orden: p.orden, persona_id: unaAsignacion(p.asignacion)?.persona_id ?? null })),
  }));
  const porHacer = asignacionesMisaFija(lista, personas as PersonaAsignable[]);

  for (const x of porHacer) {
    const misa = lista.find((m) => m.id === x.misa_id)!;
    let puesto = misa.puesto.find((p) => p.orden === x.orden);
    if (!puesto) {
      const { data, error: e3 } = await db.from("puesto")
        .upsert({ misa_id: misa.id, orden: x.orden, nombre: nombresPuesto(x.orden)[x.orden - 1] }, { onConflict: "misa_id,orden" })
        .select("id, orden, nombre").single();
      if (e3) throw new Error(e3.message);
      puesto = { ...data, asignacion: null };
    }
    await asignar(db, puesto.id, x.persona_id, misa.inicia_en);
  }
  return porHacer.length;
}
