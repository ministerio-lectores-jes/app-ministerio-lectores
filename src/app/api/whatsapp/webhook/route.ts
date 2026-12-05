import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase";
import { firmaValida, leerPayload } from "@/lib/whatsapp";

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

/** Respuestas de los lectores (botones "Confirmo" / "No podré") y estados de entrega. */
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
        const payload = msg.button?.payload ?? msg.interactive?.button_reply?.id;
        const leido = payload ? leerPayload(payload) : null;
        if (!leido) continue;

        if (leido.accion === "confirmar") {
          await db
            .from("asignacion")
            .update({ estado: "confirmada", confirmado_en: new Date().toISOString() })
            .eq("id", leido.asignacionId);
        } else {
          await db.from("asignacion").update({ estado: "cancelada" }).eq("id", leido.asignacionId);
          // TODO fase 2: avisar a coordinación y sugerir suplentes disponibles.
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
