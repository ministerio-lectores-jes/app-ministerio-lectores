"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { generarMisasDelMes, type HorarioMisa } from "@/lib/horarios";
import { claveMes, esDomingo, finDelDia, leerMes, lectoresSugeridos, nombreDia } from "@/lib/disponibilidad";
import { localAUtc } from "@/lib/zona-horaria";
import { llenarMisasFijas } from "@/lib/asignaciones-db";
import { rangoDelMes } from "@/lib/disponibilidad";
import { leerGrupo } from "@/lib/horarios";
import { type Periodo } from "@/lib/disponibilidad";
import { whatsappConfigurado } from "@/lib/whatsapp";
import { enviarInvitacionDisponibilidad, enviarPedirAyuda, lectoresParaDisponibilidad } from "@/lib/envio-whatsapp";

const volver = (mes: string, extra = "") => redirect(`/admin/disponibilidad?mes=${mes}${extra}`);
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Crea (o completa) las misas del mes desde los horarios y abre la disponibilidad. */
export async function prepararMes(form: FormData) {
  await exigirAdministrador();
  const m = leerMes(form.get("mes")?.toString());
  const cierra = finDelDia(form.get("cierra")?.toString() ?? "");
  if (!m || !cierra) throw new Error("Mes o fecha límite no válidos");
  const clave = claveMes(m.anio, m.mes);
  const db = supabaseServidor();

  const { data: horarios, error } = await db.from("horario_misa").select("*");
  if (error) throw new Error(error.message);
  const misas = generarMisasDelMes(m.anio, m.mes, (horarios ?? []) as HorarioMisa[]);

  // Una celebración por día (el nombre se podrá cambiar al importar el misal).
  const fechas = [...new Set(misas.map((x) => x.fecha))];
  if (fechas.length) {
    const { error: e1 } = await db.from("celebracion").upsert(
      fechas.map((fecha) => ({ fecha, nombre: nombreDia(fecha), tipo: esDomingo(fecha) ? "domingo" : "entre_semana" })),
      { onConflict: "fecha,nombre", ignoreDuplicates: true },
    );
    if (e1) throw new Error(e1.message);
  }
  const { data: celebraciones } = await db.from("celebracion").select("id, fecha, nombre").in("fecha", fechas);
  const idPorFecha = new Map((celebraciones ?? []).filter((c) => c.nombre === nombreDia(c.fecha)).map((c) => [c.fecha, c.id]));

  if (misas.length) {
    const { error: e2 } = await db.from("misa").upsert(
      misas.map((x) => ({
        celebracion_id: idPorFecha.get(x.fecha),
        horario_id: x.horario_id,
        inicia_en: x.inicia_en.toISOString(),
        lugar: x.lugar,
        lectores_requeridos: lectoresSugeridos(x.fecha, x.lectores_requeridos),
        grupo: x.grupo,
      })),
      { onConflict: "inicia_en,lugar", ignoreDuplicates: true },
    );
    if (e2) throw new Error(e2.message);
  }

  const { error: e3 } = await db.from("periodo_disponibilidad").upsert(
    { mes: `${clave}-01`, abre_en: new Date().toISOString(), cierra_en: cierra.toISOString(), cerrado: false },
    { onConflict: "mes" },
  );
  if (e3) throw new Error(e3.message);

  // Los lectores de misa fija quedan asignados desde ya.
  const { desde, hasta } = rangoDelMes(m.anio, m.mes);
  await llenarMisasFijas(db, desde, hasta);

  revalidatePath("/admin/disponibilidad");
  volver(clave, `&paso=1&listo=${misas.length}`);
}

/** Agrega una misa que no está en los horarios (Nochebuena, Vigilia Pascual, etc.). */
export async function agregarMisaEspecial(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const fecha = form.get("fecha")?.toString() ?? "";
  const hora = form.get("hora")?.toString() ?? "";
  const nombre = form.get("nombre")?.toString().trim() || nombreDia(fecha);
  const lugar = form.get("lugar")?.toString().trim() || "Templo";
  const lectores = Number(form.get("lectores_requeridos") || 3);
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  const h = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!f || !h) throw new Error("Fecha u hora no válidas");

  const db = supabaseServidor();
  const { data: cel, error } = await db
    .from("celebracion")
    .upsert({ fecha, nombre, tipo: "especial" }, { onConflict: "fecha,nombre" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const inicia = localAUtc({ anio: +f[1], mes: +f[2], dia: +f[3], hora: +h[1], minuto: +h[2] });
  const { error: e2 } = await db.from("misa").insert({
    celebracion_id: cel.id, inicia_en: inicia.toISOString(), lugar, lectores_requeridos: Math.min(Math.max(lectores, 1), 12), modificada: true,
  });
  if (e2?.code === "23505") volver(mes, `&paso=1&dia=${fecha}&error=duplicada`);
  if (e2) throw new Error(e2.message);
  revalidatePath("/admin/disponibilidad");
  volver(mes, `&paso=1&dia=${fecha}&guardado=1`);
}

/** Cierra o vuelve a abrir la disponibilidad del mes. */
export async function cambiarCierre(form: FormData) {
  await exigirAdministrador();
  const id = form.get("id")?.toString();
  const mes = form.get("mes")?.toString() ?? "";
  const cerrar = form.get("cerrar") === "1";
  const cambios: Record<string, unknown> = { cerrado: cerrar };
  const nueva = finDelDia(form.get("cierra")?.toString() ?? "");
  if (!cerrar && nueva) cambios.cierra_en = nueva.toISOString();
  if (id) await supabaseServidor().from("periodo_disponibilidad").update(cambios).eq("id", id);
  revalidatePath("/admin/disponibilidad");
  const paso = form.get("paso")?.toString();
  volver(mes, paso && /^[123]$/.test(paso) ? `&paso=${paso}` : "");
}

/** Guarda las misas de un día: cuántos lectores necesita cada una, si se cancela y si la cubre otro grupo. */
export async function guardarMisasDelDia(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const dia = form.get("dia")?.toString() ?? "";
  const ids = form.getAll("misa").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!FECHA.test(dia) || ids.length === 0) volver(mes, "&paso=1");

  const db = supabaseServidor();
  const { data: actuales } = await db.from("misa").select("id, grupo, puesto ( lectura_orden )").in("id", ids);
  for (const m of actuales ?? []) {
    const lectores = Number(form.get(`${m.id}:lectores`));
    const grupo = leerGrupo(form.get(`${m.id}:grupo`));
    const cambios: Record<string, unknown> = { cancelada: form.get(`${m.id}:cancelada`) === "on", grupo };
    // Con lecturas elegidas (Vigilia, Secuencia) el número se define en Calendario.
    const conLecturas = (m.puesto ?? []).some((p) => p.lectura_orden);
    if (!conLecturas && Number.isInteger(lectores) && lectores >= 1 && lectores <= 12) cambios.lectores_requeridos = lectores;
    const { error } = await db.from("misa").update(cambios).eq("id", m.id);
    if (error) throw new Error(error.message);
    // Si ahora la cubre otro grupo, se quitan sus lectores y recordatorios.
    if (grupo && !m.grupo) {
      const { error: e2 } = await db.from("puesto").delete().eq("misa_id", m.id);
      if (e2) throw new Error(e2.message);
    }
  }
  revalidatePath("/admin/disponibilidad");
  volver(mes, `&paso=1&dia=${dia}&guardado=1`);
}

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Envía por la API de WhatsApp la invitación (o el recordatorio, si ya se le había
 * enviado) a una persona, o a todos los que faltan de responder si no se indica persona.
 */
export async function enviarDisponibilidadWhatsApp(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const periodoId = form.get("periodo")?.toString() ?? "";
  const personaId = form.get("persona")?.toString() ?? "";
  if (!UUID.test(periodoId) || !whatsappConfigurado()) volver(mes, "&paso=2");

  const db = supabaseServidor();
  const [{ data: periodo }, lectores, { data: resp }, { data: inv }] = await Promise.all([
    db.from("periodo_disponibilidad").select("*").eq("id", periodoId).maybeSingle<Periodo>(),
    lectoresParaDisponibilidad(db),
    db.from("respuesta_disponibilidad").select("persona_id").eq("periodo_id", periodoId),
    db.from("invitacion_disponibilidad").select("persona_id, veces").eq("periodo_id", periodoId),
  ]);
  if (!periodo) volver(mes, "&paso=2");
  const respondieron = new Set((resp ?? []).map((r) => r.persona_id));
  const veces = new Map((inv ?? []).map((i) => [i.persona_id, i.veces as number]));
  const destino = lectores.filter((l) =>
    l.acepta_mensajes && (UUID.test(personaId) ? l.id === personaId : !respondieron.has(l.id)));

  let enviados = 0;
  let fallidos = 0;
  for (const l of destino) {
    try {
      await enviarInvitacionDisponibilidad(db, l, periodo!, veces.get(l.id) ?? 0);
      enviados++;
    } catch (e) {
      console.error("invitación", l.id, e);
      fallidos++;
    }
  }
  revalidatePath("/admin/disponibilidad");
  volver(mes, `&paso=2&enviados=${enviados}&fallidos=${fallidos}`);
}

/** Pide por la API de WhatsApp que una persona (o varias) cubra una misa a la que le faltan lectores. */
export async function pedirAyudaWhatsApp(form: FormData) {
  await exigirAdministrador();
  const mes = form.get("mes")?.toString() ?? "";
  const dia = form.get("dia")?.toString() ?? "";
  const misaId = form.get("misa")?.toString() ?? "";
  const personas = form.getAll("persona").map(String).filter((id) => UUID.test(id));
  const extra = `&paso=3${FECHA.test(dia) ? `&dia=${dia}` : ""}`;
  if (!UUID.test(misaId) || !personas.length || !whatsappConfigurado()) volver(mes, extra);

  const db = supabaseServidor();
  const [{ data: misa }, { data: gente }] = await Promise.all([
    db.from("misa").select("id, inicia_en").eq("id", misaId).maybeSingle(),
    db.from("persona").select("id, nombre, apodo, celular").in("id", personas).eq("activo", true).eq("acepta_mensajes", true),
  ]);
  if (!misa) volver(mes, extra);

  let enviados = 0;
  let fallidos = 0;
  for (const p of gente ?? []) {
    try {
      await enviarPedirAyuda(db, p, misa!);
      enviados++;
    } catch (e) {
      console.error("pedir ayuda", p.id, e);
      fallidos++;
    }
  }
  volver(mes, `${extra}&enviados=${enviados}&fallidos=${fallidos}`);
}
