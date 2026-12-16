import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase";
import { firmaValida, leerPayload, type AccionBoton } from "@/lib/whatsapp";
import { aceptarAyuda, contestar } from "@/lib/envio-whatsapp";

/** Verificación inicial del webhook desde Meta. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (
    url.searchParams.get("hub.mode") === "subscribe" &&
    url.searchParams.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN
  ) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("prohibido", { status: 403 });
}

/**
 * Respuestas de los lectores y estados de entrega:
 * - "Confirmo" / "No podré" de un recordatorio de lectura.
 * - "Sí puedo" / "No puedo" cuando se pide ayuda para cubrir una misa.
 * A cada botón se le contesta con un mensaje corto para que sepan que llegó.
 */
export async function POST(req: Request) {
  const cuerpo = await req.text();
  const secreto = process.env.WHATSAPP_APP_SECRET ?? "";
  if (!firmaValida(cuerpo, req.headers.get("x-hub-signature-256"), secreto)) {
    return NextResponse.json({ error: "firma inválida" }, { status: 401 });
  }

  const db = supabaseServidor();
  const evento = JSON.parse(cuerpo);

  for (const entry of evento.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const valor = change.value ?? {};

      for (const st of valor.statuses ?? []) {
        await db.from("mensaje").update({ estado: st.status }).eq("wa_message_id", st.id);
      }

      for (const msg of valor.messages ?? []) {
        const celular = `+${String(msg.from ?? "").replace(/\D/g, "")}`;
        const persona = await buscarPersona(db, celular);
        // Meta a veces repite un evento: si el mensaje ya estaba guardado, no se atiende otra vez.
        const { data: nuevo } = await db.from("mensaje").upsert(
          { wa_message_id: msg.id, persona_id: persona?.id ?? null, direccion: "entrante", cuerpo: msg },
          { onConflict: "wa_message_id", ignoreDuplicates: true },
        ).select("id");
        if (!nuevo?.length) continue;

        const payload = msg.button?.payload ?? msg.interactive?.button_reply?.id;
        const leido = payload ? leerPayload(payload) : null;
        if (!leido || !persona) continue;

        try {
          const texto = await atender(db, leido.accion, leido.id, persona.id);
          if (texto) await contestar(db, celular, texto, persona.id);
        } catch (e) {
          console.error("webhook", leido, e);
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}

/** Busca a la persona por su celular. México puede llegar como 521XXXXXXXXXX o 52XXXXXXXXXX. */
async function buscarPersona(db: ReturnType<typeof supabaseServidor>, celular: string) {
  const opciones = [celular];
  const mx = /^\+521(\d{10})$/.exec(celular);
  if (mx) opciones.push(`+52${mx[1]}`);
  const { data } = await db.from("persona").select("id").in("celular", opciones).limit(1).maybeSingle();
  return data;
}

async function atender(
  db: ReturnType<typeof supabaseServidor>,
  accion: AccionBoton,
  id: string,
  personaId: string,
): Promise<string | null> {
  if (accion === "ayuda_si") return aceptarAyuda(db, personaId, id);
  if (accion === "ayuda_no") return "Gracias por responder. ¡Será en otra ocasión! Dios te bendiga.";

  // Confirmo / No podré: solo sobre una asignación de la misma persona.
  const { data: a } = await db.from("asignacion").select("id, estado, persona_id").eq("id", id).maybeSingle();
  if (!a || a.persona_id !== personaId) return null;

  if (accion === "confirmar") {
    if (a.estado !== "confirmada") {
      await db.from("asignacion").update({ estado: "confirmada", confirmado_en: new Date().toISOString() }).eq("id", a.id);
    }
    return "¡Gracias por confirmar! Te esperamos. Dios te bendiga.";
  }
  await db.from("asignacion").update({ estado: "cancelada" }).eq("id", a.id);
  await db.from("recordatorio").update({ estado: "omitido" }).eq("asignacion_id", a.id).eq("estado", "pendiente");
  return "Gracias por avisar. La coordinación buscará quién te cubra. Dios te bendiga.";
}
