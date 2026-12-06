import { NextResponse } from "next/server";
import { supabaseSesion } from "@/lib/sesion";

/** Destino del enlace que llega por correo: abre la sesión y entra al panel. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await (await supabaseSesion()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/admin/personas", url));
  }
  return NextResponse.redirect(new URL("/entrar?error=enlace", url));
}
