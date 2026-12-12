export default function Inicio() {
  return (
    <section>
      <h1>Ministerio de Lectores</h1>
      <p>Panel de administración. Desde aquí se gestionan integrantes, horarios de misa,
        disponibilidad mensual, asignaciones y recordatorios por WhatsApp.</p>
      <ul>
        <li><a href="/admin/misas">Horarios de misa (tabla editable)</a></li>
        <li><a href="/admin/personas">Integrantes y roles</a></li>
        <li><a href="/admin/disponibilidad">Disponibilidad mensual</a></li>
        <li><a href="/admin/calendario">Calendario y asignaciones</a></li>
        <li><a href="/admin/avisos">Tablero de avisos</a></li>
      </ul>
    </section>
  );
}
