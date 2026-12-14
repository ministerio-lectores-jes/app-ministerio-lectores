import { NextResponse } from "next/server";
import { supabaseSesion } from "@/lib/sesion";

/** Destino del enlace que llega por correo: abre la sesión y lleva al inicio. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await (await supabaseSesion()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/", url));
  }
  return NextResponse.redirect(new URL("/entrar?error=enlace", url));
}
