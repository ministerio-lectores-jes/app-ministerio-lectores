import { FormularioMinisterio } from "../formulario";

export default function NuevoMinisterio() {
  return (
    <section className="angosto">
      <h1>Agregar ministerio de apoyo</h1>
      <p>Un grupo que se encarga de <strong>todas las lecturas</strong> de algunas misas (por ejemplo, Pastoral Juvenil). El grupo decide quiénes leen.</p>
      <FormularioMinisterio />
    </section>
  );
}
