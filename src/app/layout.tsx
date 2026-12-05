import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ministerio de Lectores",
  description: "Disponibilidad, asignaciones y recordatorios del Ministerio de Lectores",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#5b2a86" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body>
        <header className="barra">
          <a href="/">Ministerio de Lectores</a>
          <nav>
            <a href="/admin/misas">Horarios de misa</a>
            <a href="/admin/personas">Integrantes</a>
            <a href="/admin/calendario">Calendario</a>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
