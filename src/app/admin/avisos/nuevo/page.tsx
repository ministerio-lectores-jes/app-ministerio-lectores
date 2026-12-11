import { aFechaLocal } from "@/lib/avisos";
import { FormularioAviso } from "../formulario";
import { contarDestinatarios } from "../datos";

export const dynamic = "force-dynamic";

export default async function NuevoAviso() {
  const ahora = new Date();
  // Propone mañana a las 9:00 a. m. como hora programada.
  const manana = aFechaLocal(new Date(ahora.getTime() + 24 * 3600_000)).slice(0, 10) + "T09:00";
  return (
    <section className="angosto">
      <h1>Nuevo aviso</h1>
      <FormularioAviso conteo={await contarDestinatarios()} fechaInicial={manana} minimo={aFechaLocal(ahora)} />
    </section>
  );
}
