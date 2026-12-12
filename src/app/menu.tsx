"use client";

import { usePathname } from "next/navigation";

const ENLACES = [
  ["/admin/misas", "Horarios de misa"],
  ["/admin/personas", "Integrantes"],
  ["/admin/disponibilidad", "Disponibilidad"],
  ["/admin/calendario", "Calendario"],
  ["/admin/lecturas", "Lecturas"],
  ["/admin/avisos", "Avisos"],
];

/** Menú de administración. No se muestra en las páginas de los lectores. */
export function Menu() {
  const ruta = usePathname();
  if (ruta.startsWith("/disponibilidad")) return null;
  return (
    <nav>
      {ENLACES.map(([href, texto]) => (
        <a key={href} href={href} aria-current={ruta.startsWith(href) ? "page" : undefined}>{texto}</a>
      ))}
    </nav>
  );
}
