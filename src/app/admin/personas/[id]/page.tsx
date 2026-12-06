import { notFound } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase";
import type { Integrante } from "@/lib/integrantes";
import { FormularioIntegrante } from "../formulario";

export const dynamic = "force-dynamic";

export default async function EditarIntegrante({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await supabaseServidor().from("persona").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <section className="angosto">
      <h1>Editar integrante</h1>
      <FormularioIntegrante integrante={data as Integrante} />
    </section>
  );
}
