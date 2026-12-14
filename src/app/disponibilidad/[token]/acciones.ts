"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase";
import { misasDeDiasMarcados, periodoAbierto, rangoDelMes, type Periodo } from "@/lib/disponibilidad";
import { pideDisponibilidad, type MisaAsignable } from "@/lib/calendario";
import {
  DURACION_VERIFICACION_S, digitosCoinciden, firmaValida, firmaVerificacion, nombreCookie, secretoVerificacion,
} from "@/lib/verificacion-lector";

/** El lector escribe los últimos 4 dígitos de su celular; si coinciden, se recuerda en este aparato. */
export async function verificarLector(form: FormData) {
  const token = form.get("token")?.toString() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) redirect("/");
  const db = supabaseServidor();
  const { data: persona } = await db.from("persona").select("celular").eq("token_acceso", token).eq("activo", true).maybeSingle();
  if (!persona) redirect("/");
  if (!digitosCoinciden(form.get("digitos")?.toString() ?? "", persona.celular)) {
    // Una pequeña espera para que no convenga probar números al azar.
    await new Promise((r) => setTimeout(r, 1500));
    redirect(`/disponibilidad/${token}?error=digitos`);
  }
  (await cookies()).set(nombreCookie(token), firmaVerificacion(token, persona.celular, secretoVerificacion()), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    maxAge: DURACION_VERIFICACION_S, path: `/disponibilidad/${token}`,
  });
  redirect(`/disponibilidad/${token}`);
}

/** Guarda lo que marcó el lector. Solo con su enlace personal y con el mes abierto. */
export async function guardarDisponibilidad(form: FormData) {
  const token = form.get("token")?.toString() ?? "";
  const periodoId = form.get("periodo")?.toString() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(token) || !/^[0-9a-f-]{36}$/i.test(periodoId)) redirect("/");

  const db = supabaseServidor();
  const { data: persona } = await db.from("persona").select("id, tipo, misa_fija_horario_id, lee_entre_semana, celular").eq("token_acceso", token).eq("activo", true).maybeSingle();
  const { data: periodo } = await db.from("periodo_disponibilidad").select("*").eq("id", periodoId).maybeSingle<Periodo>();
  if (!persona || !periodo) redirect("/");
  // Sin los 4 dígitos verificados no se guarda nada (aunque alguien envíe el formulario directo).
  const cookie = (await cookies()).get(nombreCookie(token))?.value;
  if (!firmaValida(cookie, token, persona.celular, secretoVerificacion())) redirect(`/disponibilidad/${token}`);
  if (!periodoAbierto(periodo)) redirect(`/disponibilidad/${token}?cerrado=1`);

  const [anio, mes] = periodo.mes.split("-").map(Number);
  const { desde, hasta } = rangoDelMes(anio, mes);
  const { data: todas } = await db.from("misa").select("id, horario_id, inicia_en, grupo, celebracion:celebracion_id ( tipo )")
    .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).eq("cancelada", false);
  const misas = ((todas ?? []) as unknown as ({ id: string } & MisaAsignable)[]).filter((m) => pideDisponibilidad(persona, m));
  const ids = misas.map((m) => m.id);
  const marcados = misasDeDiasMarcados(form, misas);
  const diasMarcados = new Set(form.getAll("dia").map(String)).size;
  const ahora = new Date().toISOString();

  if (ids.length) {
    const { error } = await db.from("disponibilidad").upsert(
      ids.map((misa_id) => ({ persona_id: persona.id, misa_id, puede: marcados.has(misa_id), respondido_en: ahora })),
      { onConflict: "persona_id,misa_id" },
    );
    if (error) throw new Error(error.message);
  }
  const comentario = form.get("comentario")?.toString().trim().slice(0, 300) || null;
  await db.from("respuesta_disponibilidad").upsert(
    { periodo_id: periodo.id, persona_id: persona.id, comentario, respondido_en: ahora },
    { onConflict: "periodo_id,persona_id" },
  );

  redirect(`/disponibilidad/${token}?guardado=${diasMarcados}`);
}
