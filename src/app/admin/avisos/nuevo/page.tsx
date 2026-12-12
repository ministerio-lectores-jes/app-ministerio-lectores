import { aFechaLocal } from "@/lib/avisos";
import { FormularioAviso } from "../formulario";
import { contarDestinatarios } from "../datos";
import { cambiosDelAnio, textoAvisoCambio } from "@/lib/cambio-horario";

export const dynamic = "force-dynamic";

export default async function NuevoAviso({ searchParams }: { searchParams: Promise<{ cambio?: string }> }) {
  const { cambio } = await searchParams;
  const c = cambio ? cambiosDelAnio(Number(cambio.slice(0, 4))).find((x) => x.fecha === cambio) : undefined;
  const propuesto = c ? textoAvisoCambio(c) : undefined;
  const ahora = new Date();
  // Propone mañana a las 9:00 a. m. como hora programada.
  const manana = aFechaLocal(new Date(ahora.getTime() + 24 * 3600_000)).slice(0, 10) + "T09:00";
  return (
    <section className="angosto">
      <h1>Nuevo aviso</h1>
      <FormularioAviso conteo={await contarDestinatarios()} fechaInicial={manana} tituloInicial={propuesto?.titulo} textoInicial={propuesto?.texto} minimo={aFechaLocal(ahora)} />
    </section>
  );
}
