import type { Administrador } from "@/lib/sesion";

/** Muestra quién tiene la sesión abierta y el botón para salir. */
export function BarraSesion({ admin }: { admin: Administrador }) {
  return (
    <div className="sesion">
      <span>Sesión: {admin.nombre}</span>
      <form action="/salir" method="post">
        <button type="submit" className="secundario">Salir</button>
      </form>
    </div>
  );
}
