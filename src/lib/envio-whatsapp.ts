import type { SupabaseClient } from "@supabase/supabase-js";
import { TIPOS_LECTOR, horaMisa, nombreMes, periodoAbierto, type Periodo } from "./disponibilidad";
import { nombresPuesto } from "./calendario";
import { unaAsignacion } from "./asignaciones-db";
import { calcularRecordatorios } from "./recordatorios";
import { nombreParaSaludo } from "./integrantes";
import { ZONA_PARROQUIA, partesLocales } from "./zona-horaria";
import {
  enviarPlantilla, enviarTexto, paraApi, payloadAyudaNo, payloadAyudaSi, whatsappConfigurado,
} from "./whatsapp";

/** Nombres de las plantillas aprobadas en Meta (es_MX). */
export const PLANTILLAS = {
  recordatorioLectura: "recordatorio_lectura_v2",
  invitacion: "invitacion_disponibilidad",
  recordatorioDisponibilidad: "recordatorio_disponibilidad",
  pedirAyuda: "pedir_ayuda_lectura",
} as const;

/** Días antes del cierre en que se recuerda solo a quien no ha marcado sus días. */
export const DIAS_RECORDATORIO_DISPONIBILIDAD = 4;

/** Línea {{6}} del recordatorio de lectura. Meta no acepta variables vacías. */
export function leeranContigo(apodos: string[]): string {
  const n = apodos.filter(Boolean);
  if (n.length === 0) return "Por ahora eres el único lector asignado a esta misa.";
  const lista = n.length === 1 ? n[0] : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
  return `${n.length === 1 ? "Leerá" : "Leerán"} contigo: ${lista}.`;
}

/** "sábado, 16 de enero" en la zona de la parroquia. */
export function fechaLarga(instante: string | Date, zona: string = ZONA_PARROQUIA): string {
  return new Date(instante).toLocaleDateString("es-MX", { timeZone: zona, weekday: "long", day: "numeric", month: "long" });
}

/** Mensajes de la disponibilidad solo de 9:00 a. m. a 8:59 p. m. (hora de Juárez). */
export function horaHabil(ahora: Date, zona: string = ZONA_PARROQUIA): boolean {
  const { hora } = partesLocales(ahora, zona);
  return hora >= 9 && hora < 21;
}

/**
 * ¿Toca el recordatorio automático de disponibilidad a esta persona?
 * Solo una vez: si se le invitó (veces = 1), no ha respondido, faltan
 * DIAS_RECORDATORIO_DISPONIBILIDAD días o menos para el cierre y la invitación
 * salió hace más de un día.
 */
export function tocaRecordarDisponibilidad(
  periodo: Pick<Periodo, "cerrado" | "cierra_en">,
  invitacion: { enviado_en: string; veces: number } | undefined,
  respondio: boolean,
  ahora: Date,
): boolean {
  if (!invitacion || respondio || invitacion.veces >= 2 || !periodoAbierto(periodo, ahora)) return false;
  const DIA = 24 * 60 * 60 * 1000;
  const cierra = new Date(periodo.cierra_en).getTime();
  return cierra - ahora.getTime() <= DIAS_RECORDATORIO_DISPONIBILIDAD * DIA
    && ahora.getTime() - new Date(invitacion.enviado_en).getTime() >= DIA;
}

interface LectorDestino { id: string; nombre: string; apodo: string | null; celular: string; token_acceso: string }

/** Envía la invitación (o el recordatorio) de disponibilidad con su botón "Marcar mis días". */
export async function enviarInvitacionDisponibilidad(
  db: SupabaseClient,
  persona: LectorDestino,
  periodo: Periodo,
  veces: number,
): Promise<void> {
  const [anio, mes] = periodo.mes.split("-").map(Number);
  const plantilla = veces > 0 ? PLANTILLAS.recordatorioDisponibilidad : PLANTILLAS.invitacion;
  const { id: waId } = await enviarPlantilla({
    para: paraApi(persona.celular),
    plantilla,
    variables: [nombreParaSaludo(persona), nombreMes(anio, mes), fechaLarga(periodo.cierra_en)],
    botonUrl: persona.token_acceso,
  });
  await db.from("invitacion_disponibilidad").upsert(
    { periodo_id: periodo.id, persona_id: persona.id, enviado_en: new Date().toISOString(), veces: veces + 1 },
    { onConflict: "periodo_id,persona_id" },
  );
  await db.from("mensaje").insert({ wa_message_id: waId, persona_id: persona.id, direccion: "saliente", plantilla });
}

/** Lectores a quienes se les pide disponibilidad (activos y que aceptan mensajes). */
export async function lectoresParaDisponibilidad(db: SupabaseClient): Promise<(LectorDestino & { acepta_mensajes: boolean })[]> {
  const { data, error } = await db.from("persona")
    .select("id, nombre, apodo, celular, token_acceso, acepta_mensajes")
    .eq("activo", true)
    .or(`tipo.in.(${TIPOS_LECTOR.join(",")}),and(tipo.eq.lector_misa_fija,lee_entre_semana.eq.true)`);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * Cron: recuerda una sola vez, por la API, a quien recibió la invitación y no ha
 * marcado sus días cuando faltan pocos días para el cierre.
 */
export async function procesarDisponibilidad(db: SupabaseClient, ahora: Date) {
  if (!whatsappConfigurado()) return { omitido: "WhatsApp no está configurado" };
  if (!horaHabil(ahora)) return { omitido: "fuera de horario (9 a. m. a 9 p. m.)" };

  const { data: periodos, error } = await db.from("periodo_disponibilidad")
    .select("*").eq("cerrado", false).gt("cierra_en", ahora.toISOString());
  if (error) throw new Error(error.message);

  let recordados = 0;
  let fallidos = 0;
  for (const periodo of (periodos ?? []) as Periodo[]) {
    const [{ data: inv }, { data: resp }] = await Promise.all([
      db.from("invitacion_disponibilidad").select("persona_id, enviado_en, veces").eq("periodo_id", periodo.id),
      db.from("respuesta_disponibilidad").select("persona_id").eq("periodo_id", periodo.id),
    ]);
    const invitacion = new Map((inv ?? []).map((i) => [i.persona_id, i]));
    const respondieron = new Set((resp ?? []).map((r) => r.persona_id));
    const lectores = await lectoresParaDisponibilidad(db);
    for (const l of lectores) {
      const i = invitacion.get(l.id);
      if (!l.acepta_mensajes || !tocaRecordarDisponibilidad(periodo, i, respondieron.has(l.id), ahora)) continue;
      try {
        await enviarInvitacionDisponibilidad(db, l, periodo, i!.veces);
        recordados++;
      } catch {
        fallidos++;
      }
    }
  }
  return { recordados, fallidos };
}

/** Pide a un lector que cubra una misa. Los botones regresan al webhook con el id de la misa. */
export async function enviarPedirAyuda(
  db: SupabaseClient,
  persona: { id: string; nombre: string; apodo: string | null; celular: string },
  misa: { id: string; inicia_en: string },
): Promise<void> {
  const { id: waId } = await enviarPlantilla({
    para: paraApi(persona.celular),
    plantilla: PLANTILLAS.pedirAyuda,
    variables: [nombreParaSaludo(persona), fechaLarga(misa.inicia_en), horaMisa(misa.inicia_en)],
    botones: [payloadAyudaSi(misa.id), payloadAyudaNo(misa.id)],
  });
  await db.from("mensaje").insert({ wa_message_id: waId, persona_id: persona.id, direccion: "saliente", plantilla: PLANTILLAS.pedirAyuda });
}

type Puesto = { id: string; orden: number; nombre: string; asignacion: { id: string; persona_id: string; estado: string } | { id: string; persona_id: string; estado: string }[] | null };

/**
 * Alguien tocó "Sí puedo": se le asigna el primer puesto libre de la misa (o el de
 * alguien que avisó que no podrá) con sus recordatorios. Devuelve el texto de respuesta.
 */
export async function aceptarAyuda(db: SupabaseClient, personaId: string, misaId: string): Promise<string> {
  const { data: misa } = await db.from("misa")
    .select("id, inicia_en, lectores_requeridos, cancelada, grupo, puesto ( id, orden, nombre, asignacion ( id, persona_id, estado ) )")
    .eq("id", misaId).maybeSingle();
  if (!misa || misa.cancelada || misa.grupo || new Date(misa.inicia_en) <= new Date()) {
    return "¡Gracias por tu disposición! Esa misa ya no necesita lectores. Dios te bendiga.";
  }
  const cuando = `el ${fechaLarga(misa.inicia_en)} a las ${horaMisa(misa.inicia_en)}`;
  const puestos = ((misa.puesto ?? []) as Puesto[]).sort((a, b) => a.orden - b.orden);
  if (puestos.some((p) => { const a = unaAsignacion(p.asignacion); return a?.persona_id === personaId && a.estado !== "cancelada"; })) {
    return `¡Gracias! Ya estás anotado para la misa del ${cuando}.`;
  }

  let libre = puestos.find((p) => { const a = unaAsignacion(p.asignacion); return !a || a.estado === "cancelada"; });
  if (!libre) {
    const orden = puestos.length + 1;
    if (orden > misa.lectores_requeridos) {
      return `¡Muchas gracias! Alguien más ya cubrió la misa del ${cuando}. Te tendremos en cuenta para la próxima.`;
    }
    const { data, error } = await db.from("puesto")
      .upsert({ misa_id: misa.id, orden, nombre: nombresPuesto(orden)[orden - 1] }, { onConflict: "misa_id,orden" })
      .select("id, orden, nombre").single();
    if (error) throw new Error(error.message);
    libre = { ...data, asignacion: null };
  }

  const anterior = unaAsignacion(libre.asignacion);
  if (anterior) await db.from("asignacion").delete().eq("id", anterior.id);
  const { data: nueva, error } = await db.from("asignacion")
    .insert({ puesto_id: libre.id, persona_id: personaId, estado: "confirmada", confirmado_en: new Date().toISOString() })
    .select("id").single();
  if (error) throw new Error(error.message);
  await db.from("recordatorio").insert(calcularRecordatorios(new Date(misa.inicia_en)).map((r) => ({
    asignacion_id: nueva.id, tipo: r.tipo, programado_para: r.programadoPara.toISOString(),
  })));
  return `¡Muchas gracias! Quedaste anotado para la *${libre.nombre}* en la misa del ${cuando}. Te enviaremos un recordatorio un día antes. Dios te bendiga.`;
}

/** Responde con texto libre (permitido porque la persona acaba de escribir). No falla si no se puede. */
export async function contestar(db: SupabaseClient, celular: string, texto: string, personaId?: string) {
  try {
    const { id } = await enviarTexto(paraApi(celular), texto);
    await db.from("mensaje").insert({ wa_message_id: id, persona_id: personaId ?? null, direccion: "saliente", cuerpo: { texto } });
  } catch {
    // Si no se pudo contestar, lo importante (la confirmación) ya quedó guardado.
  }
}
