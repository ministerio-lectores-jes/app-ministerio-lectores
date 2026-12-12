import type { SupabaseClient } from "@supabase/supabase-js";
import { PLANTILLA_AVISO, avisoEnSilencio, textoParaPlantilla } from "./avisos";
import { nombreParaSaludo } from "./integrantes";
import { enviarPlantilla } from "./whatsapp";

/** Cuántos mensajes de aviso se mandan como máximo en cada pasada del cron. */
const LIMITE_POR_PASADA = 40;

/**
 * Envía los avisos cuya hora ya llegó. Fuera del horario de silencio:
 * 1. Crea un renglón en aviso_envio por cada destinatario (activos que aceptan mensajes y avisos).
 * 2. Envía los pendientes con la plantilla aviso_lectores.
 * 3. Marca el aviso como enviado cuando ya no le quedan pendientes.
 */
export async function procesarAvisos(db: SupabaseClient, ahora: Date) {
  if (!process.env.WHATSAPP_PHONE_NUMBER_ID || !process.env.WHATSAPP_ACCESS_TOKEN) {
    return { omitido: "WhatsApp no está configurado" };
  }
  if (avisoEnSilencio(ahora)) return { omitido: "horario de silencio" };

  const { data: avisos, error } = await db
    .from("aviso")
    .select("id, titulo, texto, tipos")
    .is("enviado_en", null)
    .eq("cancelado", false)
    .lte("programado_para", ahora.toISOString())
    .order("programado_para")
    .limit(10);
  if (error) throw new Error(error.message);

  let enviados = 0;
  let fallidos = 0;

  for (const aviso of avisos ?? []) {
    // 1. Destinatarios (si ya existen, no se duplican).
    const { data: personas } = await db
      .from("persona")
      .select("id")
      .eq("activo", true)
      .eq("acepta_mensajes", true)
      .eq("recibe_avisos", true)
      .in("tipo", aviso.tipos);
    if (personas?.length) {
      await db
        .from("aviso_envio")
        .upsert(personas.map((p) => ({ aviso_id: aviso.id, persona_id: p.id })), {
          onConflict: "aviso_id,persona_id",
          ignoreDuplicates: true,
        });
    }

    // 2. Pendientes de este aviso.
    const { data: pendientes } = await db
      .from("aviso_envio")
      .select("id, persona:persona_id ( nombre, apodo, celular )")
      .eq("aviso_id", aviso.id)
      .eq("estado", "pendiente")
      .limit(LIMITE_POR_PASADA - enviados - fallidos);

    for (const envio of pendientes ?? []) {
      const persona = envio.persona as any;
      try {
        const { id: waId } = await enviarPlantilla({
          para: persona.celular.replace(/^\+/, ""),
          plantilla: PLANTILLA_AVISO,
          variables: [nombreParaSaludo(persona), aviso.titulo, textoParaPlantilla(aviso.texto)],
        });
        await db.from("aviso_envio")
          .update({ estado: "enviado", enviado_en: new Date().toISOString(), wa_message_id: waId })
          .eq("id", envio.id);
        await db.from("mensaje").insert({ wa_message_id: waId, direccion: "saliente", plantilla: PLANTILLA_AVISO });
        enviados++;
      } catch (e) {
        await db.from("aviso_envio").update({ estado: "fallido", error: String(e) }).eq("id", envio.id);
        fallidos++;
      }
    }

    // 3. ¿Quedan pendientes?
    const { count } = await db
      .from("aviso_envio")
      .select("id", { count: "exact", head: true })
      .eq("aviso_id", aviso.id)
      .eq("estado", "pendiente");
    if (!count) await db.from("aviso").update({ enviado_en: new Date().toISOString() }).eq("id", aviso.id);

    if (enviados + fallidos >= LIMITE_POR_PASADA) break;
  }

  return { enviados, fallidos };
}
