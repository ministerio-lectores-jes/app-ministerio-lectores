import type { SupabaseClient } from "@supabase/supabase-js";
import { PLANTILLA_AVISO, avisoEnSilencio, textoParaPlantilla } from "./avisos";
import { horaMisa } from "./disponibilidad";
import { fechaLarga } from "./envio-whatsapp";
import { nombreParaSaludo } from "./integrantes";
import { planearLecturas, type PuestoActual } from "./lecturas-misa";
import { enviarPlantilla, paraApi, whatsappConfigurado } from "./whatsapp";

export const TITULO_CAMBIO = "Cambio en tu lectura";

/** Aviso para quien tenía una lectura que ya no se hará. */
export function textoLecturaQuitada(lectura: string, iniciaEn: string): string {
  return `En la misa del ${fechaLarga(iniciaEn)} a las ${horaMisa(iniciaEn)} ya no se hará la lectura que te tocaba (${lectura}). `
    + "Ya no es necesario que la prepares. ¡Gracias por tu servicio!";
}

/**
 * Deja la misa con estas lecturas (todo o nada) y anota un aviso para cada lector
 * que se quedó sin la suya. Después de llamarla, conviene llamar a procesarCambios.
 */
export async function cambiarLecturasDeMisa(
  db: SupabaseClient,
  misa: { id: string; inicia_en: string },
  actuales: PuestoActual[],
  nuevas: { nombre: string; lectura_orden: number | null }[],
): Promise<number> {
  const { filas, quitados } = planearLecturas(actuales, nuevas);
  const avisar = new Date(misa.inicia_en) > new Date() ? quitados : [];
  const { data: personas, error } = avisar.length
    ? await db.from("persona").select("id, acepta_mensajes").in("id", avisar.map((p) => p.persona_id))
    : { data: [], error: null };
  if (error) throw new Error(error.message);
  // A quien no acepta mensajes automáticos se le avisa a mano: queda anotado como "omitido".
  const acepta = new Set((personas ?? []).filter((p) => p.acepta_mensajes).map((p) => p.id));
  const { error: e2 } = await db.rpc("guardar_lecturas_misa", {
    p_misa: misa.id,
    p_filas: filas,
    p_avisos: avisar.map((p) => ({
      persona_id: p.persona_id,
      texto: textoLecturaQuitada(p.nombre, misa.inicia_en),
      estado: acepta.has(p.persona_id!) ? "pendiente" : "omitido",
    })),
  });
  if (e2) throw new Error(e2.message);
  return avisar.length;
}

/**
 * Envía los avisos de lecturas quitadas. Se llama al guardar y también desde el cron, para
 * los que quedaron esperando (de 10 p. m. a 7 a. m. no se envía nada).
 */
export async function procesarCambios(db: SupabaseClient, ahora: Date) {
  if (!whatsappConfigurado()) return { omitido: "WhatsApp no está configurado" };
  if (avisoEnSilencio(ahora)) return { omitido: "horario de silencio" };
  const { data, error } = await db.from("aviso_cambio")
    .select(`id, texto, persona_id, persona:persona_id ( nombre, apodo, celular ),
      misa:misa_id ( inicia_en, cancelada, puesto ( asignacion ( persona_id, estado ) ) )`)
    .eq("estado", "pendiente").order("creado_en").limit(20);
  if (error) throw new Error(error.message);

  let enviados = 0;
  let fallidos = 0;
  for (const aviso of (data ?? []) as any[]) {
    // Si la misa ya empezó, o la persona volvió a quedar asignada, el aviso ya no aplica.
    const deNuevo = aviso.misa.puesto.flatMap((p: any) => p.asignacion ?? [])
      .some((a: any) => a.persona_id === aviso.persona_id && a.estado !== "cancelada");
    const sigue = !aviso.misa.cancelada && !deNuevo && new Date(aviso.misa.inicia_en) > ahora;
    // Se aparta antes de enviarlo para que el botón y el cron no lo manden dos veces.
    const { data: apartado } = await db.from("aviso_cambio")
      .update({ estado: sigue ? "enviado" : "omitido", enviado_en: sigue ? ahora.toISOString() : null })
      .eq("id", aviso.id).eq("estado", "pendiente").select("id");
    if (!sigue || !apartado?.length) continue;
    try {
      const { id: waId } = await enviarPlantilla({
        para: paraApi(aviso.persona.celular),
        plantilla: PLANTILLA_AVISO,
        variables: [nombreParaSaludo(aviso.persona), TITULO_CAMBIO, textoParaPlantilla(aviso.texto)],
      });
      await db.from("aviso_cambio").update({ wa_message_id: waId }).eq("id", aviso.id);
      await db.from("mensaje").insert({ wa_message_id: waId, persona_id: aviso.persona_id, direccion: "saliente", plantilla: PLANTILLA_AVISO });
      enviados++;
    } catch (e) {
      await db.from("aviso_cambio").update({ estado: "fallido", enviado_en: null, error: String(e) }).eq("id", aviso.id);
      fallidos++;
    }
  }
  return { enviados, fallidos };
}
