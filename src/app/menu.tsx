"use client";

import { usePathname } from "next/navigation";

/** Menú de administración. No se muestra en las páginas de los lectores. */
export function Menu() {
  const ruta = usePathname();
  if (ruta.startsWith("/disponibilidad")) return null;
  return (
    <nav>
      <a href="/admin/misas">Horarios de misa</a>
      <a href="/admin/personas">Integrantes</a>
      <a href="/admin/disponibilidad">Disponibilidad</a>
      <a href="/admin/calendario">Calendario</a>
      <a href="/admin/avisos">Avisos</a>
    </nav>
  );
}
