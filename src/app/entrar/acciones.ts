"use server";

import { headers } from "next/headers";
import { buscarAdministrador, supabaseSesion } from "@/lib/sesion";

export interface EstadoEntrar {
  mensaje?: string;
  error?: string;
}

/** Envía un enlace de inicio de sesión al correo, solo si es de un administrador. */
export async function enviarEnlace(_previo: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const correo = form.get("correo")?.toString().trim().toLowerCase() ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return { error: "Escribe un correo válido." };

  if (!(await buscarAdministrador(correo))) {
    return { error: "Ese correo no tiene permiso para entrar. Pide a un administrador que lo agregue." };
  }

  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const { error } = await (await supabaseSesion()).auth.signInWithOtp({
    email: correo,
    options: { emailRedirectTo: `${origen}/auth/confirmar` },
  });
  if (error) return { error: `No se pudo enviar el correo: ${error.message}` };

  return { mensaje: `Listo. Revisa ${correo} y abre el enlace en este mismo navegador.` };
}
