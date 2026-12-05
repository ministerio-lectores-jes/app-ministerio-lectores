export default async function Disponibilidad({ params }: { params: Promise<{ token: string }> }) {
  await params;
  return (
    <section>
      <h1>Mi disponibilidad</h1>
      <p>Próximo paso: aquí cada lector marca en qué misas del mes puede leer, desde el enlace que recibe por WhatsApp.</p>
    </section>
  );
}
