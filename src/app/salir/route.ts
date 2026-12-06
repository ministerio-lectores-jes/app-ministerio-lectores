import { NextResponse } from "next/server";
import { supabaseSesion } from "@/lib/sesion";

export async function POST(req: Request) {
  await (await supabaseSesion()).auth.signOut();
  return NextResponse.redirect(new URL("/entrar", req.url), { status: 303 });
}
