import { NextResponse } from "next/server";
import { accionPendiente } from "@/lib/recordatorios";
import { supabaseServidor } from "@/lib/supabase";
import { enviarPlantilla, payloadCancelar, payloadConfirmar } from "@/lib/whatsapp";
import { ZONA_PARROQUIA } from "@/lib/zona-horaria";
import { nombreParaSaludo } from "@/lib/integrantes";
import { procesarAvisos } from "@/lib/envio-avisos";

/**
 * Se llama cada 5 minutos (Vercel Cron o Supabase pg_cron).
 * Envía los recordatorios pendientes cuya hora ya llegó y los avisos programados.
 */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  // Sin CRON_SECRET configurado la ruta queda cerrada (evita aceptar "Bearer undefined").
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }

  const db = supabaseServidor();
  const ahora = new Date();

  const { data: pendientes, error } = await db
    .from("recordatorio")
    .select(
      `id, tipo, programado_para,
       asignacion:asignacion_id (
         id, estado,
         persona:persona_id ( nombre, apodo, celular, acepta_mensajes ),
         puesto:puesto_id ( tipo, misa:misa_id ( inicia_en, lugar, cancelada ) )
       )`,
    )
    .eq("estado", "pendiente")
    .lte("programado_para", ahora.toISOString())
    .limit(50);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const resultados: { id: string; estado: string }[] = [];

  for (const r of pendientes ?? []) {
    // Supabase devuelve las relaciones anidadas; se tipan de forma laxa aquí.
    const a = r.asignacion as any;
    const misa = a?.puesto?.misa;
    const persona = a?.persona;
    const iniciaEn = new Date(misa?.inicia_en);

    const accion =
      !a || a.estado === "cancelada" || misa?.cancelada || !persona?.acepta_mensajes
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

    try {
      const { id: waId } = await enviarPlantilla({
        para: persona.celular.replace(/^\+/, ""),
        plantilla: "recordatorio_lectura",
        variables: [nombreParaSaludo(persona), NOMBRES_PUESTO[a.puesto.tipo] ?? a.puesto.tipo, fecha, hora, misa.lugar],
        botones: [payloadConfirmar(a.id), payloadCancelar(a.id)],
      });
      await db.from("recordatorio").update({ estado: "enviado", enviado_en: ahora.toISOString() }).eq("id", r.id);
      await db.from("mensaje").insert({ wa_message_id: waId, direccion: "saliente", plantilla: "recordatorio_lectura" });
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

  return NextResponse.json({ procesados: resultados.length, resultados, avisos });
}

const NOMBRES_PUESTO: Record<string, string> = {
  primera_lectura: "Primera lectura",
  salmo: "Salmo responsorial",
  segunda_lectura: "Segunda lectura",
  preces: "Oración de los fieles",
  monicion: "Moniciones",
};
