import type { Metadata, Viewport } from "next";
import { partesLocales } from "@/lib/zona-horaria";
import { TONOS, tiempoLiturgico } from "@/lib/tiempo-liturgico";
import "./globals.css";

// El color se recalcula cada hora para cambiar solo con el tiempo litúrgico.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Ministerio de Lectores",
  description: "Disponibilidad, asignaciones y recordatorios del Ministerio de Lectores",
  manifest: "/manifest.webmanifest",
};

function tiempoDeHoy() {
  const { anio, mes, dia } = partesLocales(new Date());
  return tiempoLiturgico(anio, mes, dia);
}

export function generateViewport(): Viewport {
  return { themeColor: TONOS[tiempoDeHoy().color] };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const tiempo = tiempoDeHoy();
  return (
    <html lang="es-MX">
      <body style={{ "--morado": TONOS[tiempo.color] } as React.CSSProperties}>
        <header className="barra">
          <div>
            <a href="/">Ministerio de Lectores</a>
            <span className="tiempo-liturgico">{tiempo.nombre}</span>
          </div>
          <nav>
            <a href="/admin/misas">Horarios de misa</a>
            <a href="/admin/personas">Integrantes</a>
            <a href="/admin/calendario">Calendario</a>
            <a href="/admin/avisos">Avisos</a>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
