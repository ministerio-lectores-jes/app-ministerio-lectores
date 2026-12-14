"use client";

import { useState } from "react";
import { Printer } from "lucide-react";

export interface MisaIncompleta { dia: string; hora: string; faltan: number; enlace: string }

/**
 * Botón de imprimir. Si hay misas con lecturas sin asignar, primero muestra
 * cuáles son y pregunta si de todos modos se quiere imprimir.
 */
export function BotonImprimir({ incompletas = [] }: { incompletas?: MisaIncompleta[] }) {
  const [preguntando, setPreguntando] = useState(false);
  const total = incompletas.reduce((s, m) => s + m.faltan, 0);
  const imprimir = () => { setPreguntando(false); setTimeout(() => window.print(), 50); };

  return (
    <div className="imprimir-con-aviso no-imprimir">
      <button type="button" className="grande" onClick={() => (incompletas.length ? setPreguntando(true) : imprimir())}>
        <Printer size={20} strokeWidth={1.75} aria-hidden /> Imprimir o guardar en PDF
      </button>
      {preguntando && (
        <div className="aviso-imprimir" role="alertdialog" aria-labelledby="aviso-imprimir-titulo">
          <p id="aviso-imprimir-titulo">
            <strong>Faltan {total} {total === 1 ? "lectura" : "lecturas"} por asignar en {incompletas.length} {incompletas.length === 1 ? "misa" : "misas"}:</strong>
          </p>
          <ul>
            {incompletas.map((m) => (
              <li key={`${m.dia}-${m.hora}`}>
                <a href={m.enlace}>{m.dia} · {m.hora}</a> · {m.faltan === 1 ? "falta 1" : `faltan ${m.faltan}`}
              </li>
            ))}
          </ul>
          <div className="fila">
            <button type="button" className="secundario" onClick={() => setPreguntando(false)}>Regresar a completarlas</button>
            <button type="button" onClick={imprimir}>Imprimir de todos modos</button>
          </div>
        </div>
      )}
    </div>
  );
}
