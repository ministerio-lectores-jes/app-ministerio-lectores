import { NextResponse } from "next/server";
import { exigirAdministrador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase";
import { enlaceWhatsApp, nombreMes, textoInvitacion, textoRecordatorioDisponibilidad, type Periodo } from "@/lib/disponibilidad";
import { nombreParaSaludo } from "@/lib/integrantes";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Anota que se le envió (o recordó) la invitación a un lector y abre WhatsApp
 * con el mensaje y su enlace personal ya escritos.
 */
export async function GET(req: Request) {
  await exigirAdministrador();
  const url = new URL(req.url);
  const personaId = url.searchParams.get("persona") ?? "";
  const periodoId = url.searchParams.get("periodo") ?? "";
  if (!UUID.test(personaId) || !UUID.test(periodoId)) return NextResponse.redirect(new URL("/admin/disponibilidad", url));

  const db = supabaseServidor();
  const [{ data: persona }, { data: periodo }, { data: previa }] = await Promise.all([
    db.from("persona").select("id, nombre, apodo, celular, token_acceso").eq("id", personaId).maybeSingle(),
    db.from("periodo_disponibilidad").select("*").eq("id", periodoId).maybeSingle<Periodo>(),
    db.from("invitacion_disponibilidad").select("veces").eq("periodo_id", periodoId).eq("persona_id", personaId).maybeSingle(),
  ]);
  if (!persona || !periodo) return NextResponse.redirect(new URL("/admin/disponibilidad", url));

  await db.from("invitacion_disponibilidad").upsert(
    { periodo_id: periodo.id, persona_id: persona.id, enviado_en: new Date().toISOString(), veces: (previa?.veces ?? 0) + 1 },
    { onConflict: "periodo_id,persona_id" },
  );

  const [anio, mes] = periodo.mes.split("-").map(Number);
  const titulo = nombreMes(anio, mes);
  const origen = `${req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "")}://${req.headers.get("host") ?? url.host}`;
  const enlace = `${origen}/disponibilidad/${persona.token_acceso}`;
  const limite = new Date(periodo.cierra_en).toLocaleDateString("es-MX", { timeZone: "America/Ciudad_Juarez", day: "numeric", month: "long" });
  const apodo = nombreParaSaludo(persona);
  const texto = previa
    ? textoRecordatorioDisponibilidad(apodo, titulo, enlace, limite)
    : textoInvitacion(apodo, titulo, enlace, limite);
  return NextResponse.redirect(enlaceWhatsApp(persona.celular, texto));
}
