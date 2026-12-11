import { notFound } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase";
import { aFechaLocal, estadoAviso, type Aviso } from "@/lib/avisos";
import { FormularioAviso } from "../formulario";
import { cancelarAviso } from "../acciones";
import { contarDestinatarios } from "../datos";

export const dynamic = "force-dynamic";

export default async function EditarAviso({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await supabaseServidor().from("aviso").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const aviso = data as Aviso;
  const ahora = new Date();

  if (estadoAviso(aviso, ahora) !== "programado") {
    return (
      <section className="angosto">
        <h1>{aviso.titulo}</h1>
        <p>Este aviso ya no se puede editar porque ya salió o fue cancelado.</p>
        <p style={{ whiteSpace: "pre-wrap" }}>{aviso.texto}</p>
        <a href="/admin/avisos">Volver a los avisos</a>
      </section>
    );
  }

  return (
    <section className="angosto">
      <h1>Editar aviso</h1>
      <FormularioAviso aviso={aviso} conteo={await contarDestinatarios()}
        fechaInicial={aFechaLocal(new Date(aviso.programado_para))} minimo={aFechaLocal(ahora)} />
      <form action={cancelarAviso} style={{ marginTop: "1.5rem" }}>
        <input type="hidden" name="id" value={aviso.id} />
        <button type="submit" className="secundario">Cancelar este aviso (no se enviará)</button>
      </form>
    </section>
  );
}
