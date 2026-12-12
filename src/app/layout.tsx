import type { Metadata, Viewport } from "next";
import { hoyLiturgico } from "@/lib/hoy";
import { Menu } from "./menu";
import "./globals.css";

// El color se recalcula cada hora: manda el color del día según el misal; si no está cargado, el del tiempo litúrgico.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Ministerio de Lectores",
  description: "Disponibilidad, asignaciones y recordatorios del Ministerio de Lectores",
  manifest: "/manifest.webmanifest",
};

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: (await hoyLiturgico()).tonoNavegador };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const hoy = await hoyLiturgico();
  const tiempo = hoy.tiempo;
  return (
    <html lang="es-MX">
      <body className={hoy.color === "blanco" ? "dia-blanco" : undefined} style={{ "--morado": hoy.tono } as React.CSSProperties}>
        <header className="barra">
          <div>
            <a href="/">Ministerio de Lectores</a>
            <span className="tiempo-liturgico">{tiempo.nombre}</span>
          </div>
          <Menu />
        </header>
        <main>{children}</main>
        <footer className="creditos">Aplicación creada por José Víctor Rodríguez Ordaz · Ministerio de Lectores, Parroquia Jesús El Salvador</footer>
      </body>
    </html>
  );
}
