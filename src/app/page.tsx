import { BookOpen, CalendarDays, Church, Hand, Megaphone, Users } from "lucide-react";
import { administradorActual } from "@/lib/sesion";
import { hoyLiturgico } from "@/lib/hoy";
import { NOMBRE_COLOR } from "@/lib/lecturas";
import { Cruz } from "./cruz";
import { BarraSesion } from "./barra-sesion";

export const dynamic = "force-dynamic";

const SECCIONES = [
  { href: "/admin/misas", Icono: Church, titulo: "Horarios de misa", texto: "Las misas de cada semana y cuántos lectores necesita cada una." },
  { href: "/admin/personas", Icono: Users, titulo: "Integrantes", texto: "Alta y datos de lectores, clero y colaboradores." },
  { href: "/admin/disponibilidad", Icono: Hand, titulo: "Disponibilidad", texto: "Pedir y revisar qué días puede leer cada quien." },
  { href: "/admin/calendario", Icono: CalendarDays, titulo: "Calendario", texto: "Asignar lectores a cada misa del mes." },
  { href: "/admin/lecturas", Icono: BookOpen, titulo: "Lecturas", texto: "Las lecturas de cada día, tomadas del misal." },
  { href: "/admin/avisos", Icono: Megaphone, titulo: "Avisos", texto: "Mensajes para todo el ministerio por WhatsApp." },
];

export default async function Inicio() {
  const [admin, hoy] = await Promise.all([administradorActual(), hoyLiturgico()]);
  const [a, m, d] = hoy.fecha.split("-").map(Number);
  const fechaLarga = new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString("es-MX", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  return (
    <section>
      {admin ? (
        <BarraSesion admin={admin} />
      ) : (
        <div className="sesion"><a className="boton" href="/entrar">Entrar</a></div>
      )}
      <p className="parroquia">Parroquia: Jesús El Salvador</p>
      <h1>Ministerio de Lectores</h1>
      <div className="hoy-liturgico">
        <Cruz className="icono-linea" />
        <div>
          <p className="hoy-fecha">Hoy, {fechaLarga}</p>
          {hoy.nombreDia && <p><strong>{hoy.nombreDia}</strong></p>}
          <p>
            <strong>Santoral:</strong> {hoy.santoral ?? "—"}{" · "}
            <strong>Color litúrgico:</strong> <i className={`punto-liturgico color-${hoy.color}`} /> {NOMBRE_COLOR[hoy.color]}
          </p>
        </div>
      </div>
      <p>¿Qué quieres hacer hoy? Toca un botón.</p>
      <div className="botones-inicio">
        {SECCIONES.map((s) => (
          <a key={s.href} href={s.href} className="boton-inicio">
            <s.Icono className="icono-linea" aria-hidden="true" />
            <strong>{s.titulo}</strong>
            <small>{s.texto}</small>
          </a>
        ))}
      </div>
    </section>
  );
}
