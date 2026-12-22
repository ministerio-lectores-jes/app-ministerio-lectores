import { NextResponse } from "next/server";
import { accionPendiente } from "@/lib/recordatorios";
import { supabaseServidor } from "@/lib/supabase";
import { enviarPlantilla, paraApi, payloadCancelar, payloadConfirmar, whatsappConfigurado } from "@/lib/whatsapp";
import { PLANTILLAS, leeranContigo, procesarDisponibilidad } from "@/lib/envio-whatsapp";
import { unaAsignacion } from "@/lib/asignaciones-db";
import { ZONA_PARROQUIA } from "@/lib/zona-horaria";
import { nombreParaSaludo } from "@/lib/integrantes";
import { lecturasDeMisa, lecturasParaMisas, textoLectura, type LecturaMisa } from "@/lib/lecturas-misa";
import { procesarCambios } from "@/lib/cambio-lecturas";
import { procesarAvisos } from "@/lib/envio-avisos";

/**
 * Se llama cada 5 minutos desde Supabase (pg_cron + pg_net).
 * Envía los recordatorios de lectura cuya hora ya llegó, los avisos programados,
 * el recordatorio automático de disponibilidad y los avisos de lecturas quitadas.
 */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  // Sin CRON_SECRET configurado la ruta queda cerrada (evita aceptar "Bearer undefined").
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }

  const db = supabaseServidor();
  const ahora = new Date();

  // Sin las claves de WhatsApp los recordatorios esperan (no se marcan como fallidos).
  const { data: pendientes, error } = !whatsappConfigurado() ? { data: [], error: null } : await db
    .from("recordatorio")
    .select(
      `id, tipo, programado_para,
       asignacion:asignacion_id (
         id, estado, persona_id,
         persona:persona_id ( nombre, apodo, celular, acepta_mensajes ),
         puesto:puesto_id ( nombre, lectura_orden, misa:misa_id ( inicia_en, lugar, cancelada, grupo, lecturas_fecha, lecturas_misa,
           puesto ( orden, asignacion ( persona_id, estado, persona:persona_id ( nombre, apodo ) ) ) ) )
       )`,
    )
    .eq("estado", "pendiente")
    .lte("programado_para", ahora.toISOString())
    .limit(50);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Las citas ayudan a practicar, pero si no se pueden leer el recordatorio sale igual.
  let lecturas: LecturaMisa[] = [];
  try {
    lecturas = await lecturasParaMisas(db, (pendientes ?? []).map((r) => (r.asignacion as any)?.puesto?.misa?.inicia_en).filter(Boolean));
  } catch (e) {
    console.error("lecturas del recordatorio", e);
  }

  const resultados: { id: string; estado: string }[] = [];

  for (const r of pendientes ?? []) {
    // Supabase devuelve las relaciones anidadas; se tipan de forma laxa aquí.
    const a = r.asignacion as any;
    const misa = a?.puesto?.misa;
    const persona = a?.persona;
    const iniciaEn = new Date(misa?.inicia_en);

    const accion =
      !a || a.estado === "cancelada" || misa?.cancelada || misa?.grupo || !persona?.acepta_mensajes
        ? "omitir"
        : accionPendiente(new Date(r.programado_para), iniciaEn, ahora);

    if (accion === "esperar") continue;
    if (accion === "omitir") {
      await db.from("recordatorio").update({ estado: "omitido" }).eq("id", r.id);
      resultados.push({ id: r.id, estado: "omitido" });
      continue;
    }

    const hora = iniciaEn.toLocaleTimeString("es-MX", {
      timeZone: ZONA_PARROQUIA,
      hour: "numeric",
      minute: "2-digit",
    });
    const fecha = iniciaEn.toLocaleDateString("es-MX", {
      timeZone: ZONA_PARROQUIA,
      weekday: "long",
      day: "numeric",
      month: "long",
    });

    // "Leerán contigo: …" con los demás lectores de esa misa (sin quien avisó que no podrá).
    const companeros = ((misa.puesto ?? []) as any[])
      .sort((x, y) => x.orden - y.orden)
      .map((p) => unaAsignacion(p.asignacion) as any)
      .filter((o) => o && o.estado !== "cancelada" && o.persona_id !== a.persona_id && o.persona)
      .map((o) => nombreParaSaludo(o.persona));

    // La cita va en el mismo renglón de "Leerán contigo", así no cambia la plantilla de Meta.
    const suLectura = textoLectura(a.puesto, lecturasDeMisa(misa, lecturas).juego);

    try {
      const { id: waId } = await enviarPlantilla({
        para: paraApi(persona.celular),
        plantilla: PLANTILLAS.recordatorioLectura,
        variables: [nombreParaSaludo(persona), a.puesto.nombre, fecha, hora, misa.lugar, [leeranContigo(companeros), suLectura].filter(Boolean).join(" ")],
        botones: [payloadConfirmar(a.id), payloadCancelar(a.id)],
      });
      await db.from("recordatorio").update({ estado: "enviado", enviado_en: ahora.toISOString() }).eq("id", r.id);
      await db.from("mensaje").insert({ wa_message_id: waId, persona_id: a.persona_id, direccion: "saliente", plantilla: PLANTILLAS.recordatorioLectura });
      resultados.push({ id: r.id, estado: "enviado" });
    } catch (e) {
      await db.from("recordatorio").update({ estado: "fallido", error: String(e) }).eq("id", r.id);
      resultados.push({ id: r.id, estado: "fallido" });
    }
  }

  let avisos: unknown;
  try {
    avisos = await procesarAvisos(db, ahora);
  } catch (e) {
    avisos = { error: String(e) };
  }

  let disponibilidad: unknown;
  try {
    disponibilidad = await procesarDisponibilidad(db, ahora);
  } catch (e) {
    disponibilidad = { error: String(e) };
  }

  let cambios: unknown;
  try {
    cambios = await procesarCambios(db, ahora);
  } catch (e) {
    cambios = { error: String(e) };
  }

  return NextResponse.json({ procesados: resultados.length, resultados, avisos, disponibilidad, cambios });
}
