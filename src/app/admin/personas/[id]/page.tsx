import { notFound } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase";
import type { Integrante } from "@/lib/integrantes";
import { FormularioIntegrante } from "../formulario";
import { opcionesHorario } from "../horarios";

export const dynamic = "force-dynamic";

export default async function EditarIntegrante({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = supabaseServidor();
  const [{ data }, horarios] = await Promise.all([db.from("persona").select("*").eq("id", id).maybeSingle(), opcionesHorario()]);
  if (!data) notFound();
  return (
    <section className="angosto">
      <h1>Editar integrante</h1>
      <FormularioIntegrante integrante={data as Integrante} horarios={horarios} />
    </section>
  );
}
