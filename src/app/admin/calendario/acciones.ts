"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { leerAsignaciones, type FilaAsignacion } from "@/lib/calendario";
import { guardarPuestosDeMisa, llenarMisasFijas, unaAsignacion } from "@/lib/asignaciones-db";
import { nombresPuesto } from "@/lib/calendario";
import { fechaLocal, leerMes, rangoDelMes } from "@/lib/disponibilidad";
import { cambiarLecturasDeMisa, procesarCambios } from "@/lib/cambio-lecturas";
import { nombreDeLectura } from "@/lib/lecturas";
import { elegirVigilia, esVigiliaPascual, lecturasDeMisa, lecturasParaMisas, secuenciaDe, type PuestoActual } from "@/lib/lecturas-misa";
import { leerGrupo } from "@/lib/horarios";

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
  const { data: misas } = await db.from("misa").select("id, inicia_en, lectores_requeridos, grupo, lecturas_fecha, lecturas_misa").in("id", ids);

  // Primero se revisan todas; si alguna tiene a alguien repetido, no se guarda nada.
  const porGuardar: { misa: { id: string; inicia_en: string }; filas: FilaAsignacion[] }[] = [];
  const cambiosDeGrupo: { id: string; grupo: string | null }[] = [];
  for (const misa of misas ?? []) {
    const grupo = leerGrupo(form.get(`${misa.id}:grupo`));
    if (grupo !== (misa.grupo ?? null)) cambiosDeGrupo.push({ id: misa.id, grupo });
    if (grupo) continue; // la cubre otro grupo: no lleva lectores del ministerio
    const lectura = leerAsignaciones(form, misa.lectores_requeridos, `${misa.id}:`);
    if (!lectura.ok) volver(mes, `&dia=${dia}&error=repetido`);
    if (lectura.ok) porGuardar.push({ misa, filas: lectura.filas });
  }
  for (const c of cambiosDeGrupo) {
    const { error } = await db.from("misa").update({ grupo: c.grupo }).eq("id", c.id);
    if (error) throw new Error(error.message);
    // Al pasarla a un grupo se quitan sus lectores y recordatorios.
    if (c.grupo) {
      const { error: e2 } = await db.from("puesto").delete().eq("misa_id", c.id);
      if (e2) throw new Error(e2.message);
    }
  }
  for (const x of porGuardar) await guardarPuestosDeMisa(db, x.misa, x.filas);

  // Lecturas elegidas a mano ("fecha|misa propia"); vacío = las que propone la app.
  for (const misa of misas ?? []) {
    const valor = form.get(`${misa.id}:lecturas`)?.toString();
    if (valor === undefined) continue;
    const [fecha, propia = ""] = valor.split("|");
    const nuevo = FECHA.test(fecha) ? { lecturas_fecha: fecha, lecturas_misa: propia } : { lecturas_fecha: null, lecturas_misa: null };
    if (nuevo.lecturas_fecha === misa.lecturas_fecha && nuevo.lecturas_misa === misa.lecturas_misa) continue;
    const { error } = await db.from("misa").update(nuevo).eq("id", misa.id);
    if (error) throw new Error(error.message);
    // Los números de lectura eran del otro juego.
    const { error: e2 } = await db.from("puesto").update({ lectura_orden: null }).eq("misa_id", misa.id);
    if (e2) throw new Error(e2.message);
  }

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

const UUID = /^[0-9a-f-]{36}$/i;
const CAMPOS_MISA = `id, inicia_en, lectores_requeridos, cancelada, grupo, lecturas_fecha, lecturas_misa,
  puesto ( id, orden, nombre, lectura_orden, asignacion ( id, persona_id, estado ) )`;

/** Los puestos que cuentan en una misa (con su lector), incluidos los que aún no se guardan. */
function puestosDe(misa: any): { guardados: PuestoActual[]; todos: { nombre: string; lectura_orden: number | null }[] } {
  const guardados: PuestoActual[] = misa.puesto.map((p: any) => {
    const a = unaAsignacion(p.asignacion) as { persona_id: string; estado: string } | null;
    return { id: p.id, orden: p.orden, nombre: p.nombre, lectura_orden: p.lectura_orden, persona_id: a?.persona_id ?? null, estado: a?.estado ?? null };
  });
  const todos = nombresPuesto(misa.lectores_requeridos).map((nombre, i) => {
    const p = guardados.find((x) => x.orden === i + 1);
    return { nombre: p?.nombre ?? nombre, lectura_orden: p?.lectura_orden ?? null };
  });
  return { guardados, todos };
}

/** Después de cambiar lecturas: envía los avisos que se puedan y regresa al día. */
async function terminarCambio(db: ReturnType<typeof supabaseServidor>, mes: string, dia: string, avisos: number): Promise<never> {
  if (avisos) {
    // Si falla el envío, los avisos quedan anotados y el cron los vuelve a tomar.
    try { await procesarCambios(db, new Date()); } catch (e) { console.error("avisos de cambio", e); }
  }
  revalidatePath("/admin/calendario");
  return volver(mes, `&dia=${dia}&lecturas=ok`);
}

/** Vigilia Pascual: guarda cuáles lecturas se harán. A quien pierde la suya se le avisa. */
export async function guardarLecturasVigilia(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const id = form.get("misa")?.toString() ?? "";
  if (!UUID.test(id)) return volver(mes);
  const db = supabaseServidor();
  const { data: misa, error } = await db.from("misa").select(CAMPOS_MISA).eq("id", id).single();
  if (error) throw new Error(error.message);
  const dia = fechaLocal(misa.inicia_en);
  const { juego } = lecturasDeMisa(misa, await lecturasParaMisas(db, [misa.inicia_en]));
  if (!juego || !esVigiliaPascual(juego) || misa.cancelada || misa.grupo) return volver(mes, `&dia=${dia}`);
  const elegidas = elegirVigilia(juego, new Set(form.getAll("leer").map(Number)));
  if (!elegidas) return volver(mes, `&dia=${dia}&error=pocas`);
  const n = await cambiarLecturasDeMisa(db, misa, puestosDe(misa).guardados,
    elegidas.map((l) => ({ nombre: nombreDeLectura(l), lectura_orden: l.orden })));
  await terminarCambio(db, mes, dia, n);
}

/** Agrega la Secuencia, como una lectura más, a las misas indicadas que todavía no la tengan. */
export async function agregarSecuencia(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const dia = form.get("dia")?.toString() ?? "";
  const ids = form.getAll("misa").map(String).filter((x) => UUID.test(x));
  if (!FECHA.test(dia) || !ids.length) return volver(mes);
  const db = supabaseServidor();
  const { data: misas, error } = await db.from("misa").select(CAMPOS_MISA).in("id", ids);
  if (error) throw new Error(error.message);
  const lecturas = await lecturasParaMisas(db, (misas ?? []).map((m) => m.inicia_en));
  for (const misa of misas ?? []) {
    const secuencia = secuenciaDe(lecturasDeMisa(misa, lecturas).juego);
    const { guardados, todos } = puestosDe(misa);
    if (!secuencia || misa.cancelada || misa.grupo || todos.length >= 12) continue;
    if (todos.some((p) => p.lectura_orden === secuencia.orden)) continue;
    await cambiarLecturasDeMisa(db, misa, guardados, [...todos, { nombre: nombreDeLectura(secuencia), lectura_orden: secuencia.orden }]);
  }
  await terminarCambio(db, mes, dia, 0);
}

/** Quita la Secuencia de una misa y avisa a quien la tenía. */
export async function quitarSecuencia(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const id = form.get("misa")?.toString() ?? "";
  if (!UUID.test(id)) return volver(mes);
  const db = supabaseServidor();
  const { data: misa, error } = await db.from("misa").select(CAMPOS_MISA).eq("id", id).single();
  if (error) throw new Error(error.message);
  const dia = fechaLocal(misa.inicia_en);
  const secuencia = secuenciaDe(lecturasDeMisa(misa, await lecturasParaMisas(db, [misa.inicia_en])).juego);
  const { guardados, todos } = puestosDe(misa);
  const quedan = todos.filter((p) => p.lectura_orden !== secuencia?.orden);
  if (!secuencia || quedan.length === todos.length || !quedan.length) return volver(mes, `&dia=${dia}`);
  await terminarCambio(db, mes, dia, await cambiarLecturasDeMisa(db, misa, guardados, quedan));
}
