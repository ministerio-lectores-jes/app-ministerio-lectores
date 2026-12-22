"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const ENLACES = [
  ["/", "Inicio"],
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
  const nav = useRef<HTMLElement>(null);

  // La barra queda fija arriba: se mide su alto para que la línea de sesión quede justo debajo.
  useEffect(() => {
    const barra = nav.current?.closest("header");
    if (!barra) return;
    const medir = () => document.documentElement.style.setProperty("--alto-barra", `${barra.offsetHeight}px`);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(barra);
    // En el celular el menú se desliza de lado: se muestra el botón de la página actual.
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    return () => obs.disconnect();
  }, [ruta]);

  if (ruta.startsWith("/disponibilidad")) return null;
  return (
    <nav ref={nav}>
      {ENLACES.map(([href, texto]) => (
        <a key={href} href={href} aria-current={(href === "/" ? ruta === "/" : ruta.startsWith(href)) ? "page" : undefined}>{texto}</a>
      ))}
    </nav>
  );
}
