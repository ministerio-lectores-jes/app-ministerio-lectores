import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase";

/** Cliente de Supabase que usa la sesión (cookies) de quien está navegando. */
export async function supabaseSesion() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Faltan variables de Supabase");
  const almacen = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => almacen.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) almacen.set(name, value, options);
        } catch {
          // En componentes de servidor no se pueden escribir cookies; el middleware las renueva.
        }
      },
    },
  });
}

export interface Administrador {
  correo: string;
  nombre: string;
}

/** ¿Este correo está en la lista de administradores activos? */
export async function buscarAdministrador(correo: string): Promise<Administrador | null> {
  const { data } = await supabaseServidor()
    .from("administrador")
    .select("correo, nombre")
    .eq("correo", correo.trim().toLowerCase())
    .eq("activo", true)
    .maybeSingle();
  return data;
}

/** Administrador con sesión iniciada, o null. */
export async function administradorActual(): Promise<Administrador | null> {
  const { data } = await (await supabaseSesion()).auth.getUser();
  const correo = data.user?.email;
  return correo ? buscarAdministrador(correo) : null;
}

/** Úsalo al inicio de cada página y acción de /admin. */
export async function exigirAdministrador(): Promise<Administrador> {
  const admin = await administradorActual();
  if (!admin) redirect("/entrar");
  return admin;
}
