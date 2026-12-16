import { notFound } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase";
import type { MinisterioApoyo } from "@/lib/ministerios";
import { FormularioMinisterio } from "../formulario";

export const dynamic = "force-dynamic";

export default async function EditarMinisterio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await supabaseServidor().from("ministerio_apoyo").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <section className="angosto">
      <h1>Editar ministerio de apoyo</h1>
      <FormularioMinisterio ministerio={data as MinisterioApoyo} />
    </section>
  );
}
