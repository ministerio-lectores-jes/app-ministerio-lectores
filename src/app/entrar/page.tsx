import { redirect } from "next/navigation";
import { administradorActual } from "@/lib/sesion";
import { FormularioEntrar } from "./formulario";

export const dynamic = "force-dynamic";

export default async function Entrar({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await administradorActual()) redirect("/admin/personas");
  const { error } = await searchParams;
  return (
    <section className="angosto">
      <h1>Entrar</h1>
      <p>Escribe tu correo y te enviaremos un enlace para entrar. No necesitas contraseña.</p>
      {error && <p role="alert" className="aviso-error">El enlace ya no es válido. Pide uno nuevo.</p>}
      <FormularioEntrar />
    </section>
  );
}
