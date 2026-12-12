import { administradorActual } from "@/lib/sesion";
import { BarraSesion } from "./barra-sesion";

export const dynamic = "force-dynamic";

const SECCIONES = [
  { href: "/admin/misas", icono: "⛪", titulo: "Horarios de misa", texto: "Las misas de cada semana y cuántos lectores necesita cada una." },
  { href: "/admin/personas", icono: "👥", titulo: "Integrantes", texto: "Alta y datos de lectores, clero y colaboradores." },
  { href: "/admin/disponibilidad", icono: "✋", titulo: "Disponibilidad", texto: "Pedir y revisar qué días puede leer cada quien." },
  { href: "/admin/calendario", icono: "🗓️", titulo: "Calendario", texto: "Asignar lectores a cada misa del mes." },
  { href: "/admin/lecturas", icono: "📖", titulo: "Lecturas", texto: "Las lecturas de cada día, tomadas del misal." },
  { href: "/admin/avisos", icono: "📢", titulo: "Avisos", texto: "Mensajes para todo el ministerio por WhatsApp." },
];

export default async function Inicio() {
  const admin = await administradorActual();
  return (
    <section>
      {admin ? (
        <BarraSesion admin={admin} />
      ) : (
        <div className="sesion"><a className="boton" href="/entrar">Entrar</a></div>
      )}
      <p className="parroquia">Parroquia: Jesús El Salvador</p>
      <h1>Ministerio de Lectores</h1>
      <p>¿Qué quieres hacer hoy? Toca un botón.</p>
      <div className="botones-inicio">
        {SECCIONES.map((s) => (
          <a key={s.href} href={s.href} className="boton-inicio">
            <span className="icono" aria-hidden="true">{s.icono}</span>
            <strong>{s.titulo}</strong>
            <small>{s.texto}</small>
          </a>
        ))}
      </div>
    </section>
  );
}
