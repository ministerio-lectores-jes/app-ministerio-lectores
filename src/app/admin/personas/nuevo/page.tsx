import { FormularioIntegrante } from "../formulario";
import { opcionesHorario } from "../horarios";

export const dynamic = "force-dynamic";

export default async function NuevoIntegrante() {
  const horarios = await opcionesHorario();
  return (
    <section className="angosto">
      <h1>Agregar integrante</h1>
      <FormularioIntegrante horarios={horarios} />
    </section>
  );
}
