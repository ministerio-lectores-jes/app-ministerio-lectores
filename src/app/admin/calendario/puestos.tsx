"use client";

import { useState } from "react";

export interface FilaPuesto { orden: number; nombre: string; personaId: string; estado: string | null }
export interface GrupoOpciones { etiqueta: string; opciones: { id: string; texto: string }[] }

const ESTADO: Record<string, string> = { confirmada: "✓ Confirmó", cancelada: "✗ No podrá" };

/**
 * Renglones de una misa: nombre de la lectura + lector. Quien ya tiene una
 * lectura en esta misa aparece en gris (deshabilitado) en los demás renglones.
 */
export function PuestosMisa({ filas, grupos, maxNombre }: { filas: FilaPuesto[]; grupos: GrupoOpciones[]; maxNombre: number }) {
  const [elegidos, setElegidos] = useState(() => filas.map((f) => f.personaId));

  return (
    <>
      {filas.map((f, i) => {
        const enOtros = new Set(elegidos.filter((id, j) => j !== i && id));
        const estado = elegidos[i] === f.personaId && f.estado ? ESTADO[f.estado] : undefined;
        return (
          <div key={f.orden} className="fila puesto-renglon">
            <input name={`nombre_${f.orden}`} defaultValue={f.nombre} maxLength={maxNombre}
              aria-label={`Lectura ${f.orden}`} style={{ width: "12rem" }} />
            <select name={`persona_${f.orden}`} value={elegidos[i]} aria-label={`Lector de la lectura ${f.orden}`}
              onChange={(e) => setElegidos((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}>
              <option value="">— Sin asignar —</option>
              {grupos.filter((g) => g.opciones.length > 0).map((g) => (
                <optgroup key={g.etiqueta} label={g.etiqueta}>
                  {g.opciones.map((o) => (
                    <option key={o.id} value={o.id} disabled={enOtros.has(o.id)} className={enOtros.has(o.id) ? "opcion-ocupada" : undefined}>
                      {o.texto}{enOtros.has(o.id) ? " · ya tiene lectura" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {estado && <span className={f.estado === "cancelada" ? "error-campo" : undefined}>{estado}</span>}
          </div>
        );
      })}
    </>
  );
}
