"use client";

import { useState } from "react";

export interface FilaPuesto { orden: number; nombre: string; personaId: string; estado: string | null; /** Citas que se pueden leer; si hay más de una, el sacerdote elige. */ citas?: string[]; salmo?: string | null }
export interface GrupoOpciones { etiqueta: string; opciones: { id: string; texto: string }[] }

const ESTADO: Record<string, string> = { confirmada: "✓ Confirmó", cancelada: "✗ No podrá" };

/**
 * Renglones de una misa: nombre de la lectura + lector. Quien ya tiene una
 * lectura en esta misa aparece en gris (deshabilitado) en los demás renglones.
 * Si ya lee en otra misa del mismo día se permite, pero se muestra un aviso.
 */
export function PuestosMisa({ prefijo, filas, grupos, maxNombre, enOtraMisa }: {
  /** Antepuesto al nombre de cada campo, para varias misas en un mismo formulario. */
  prefijo: string;
  filas: FilaPuesto[]; grupos: GrupoOpciones[]; maxNombre: number;
  /** persona → hora de otra misa del mismo día en la que ya está asignada. */
  enOtraMisa: Record<string, string>;
}) {
  const [elegidos, setElegidos] = useState(() => filas.map((f) => f.personaId));

  return (
    <>
      {filas.map((f, i) => {
        const enOtros = new Set(elegidos.filter((id, j) => j !== i && id));
        const estado = elegidos[i] === f.personaId && f.estado ? ESTADO[f.estado] : undefined;
        return (
          <div key={f.orden} className="fila puesto-renglon">
            <input name={`${prefijo}nombre_${f.orden}`} defaultValue={f.nombre} maxLength={maxNombre}
              aria-label={`Lectura ${f.orden}`} style={{ width: "12rem" }} />
            <select name={`${prefijo}persona_${f.orden}`} value={elegidos[i]} aria-label={`Lector de la lectura ${f.orden}`}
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
            {elegidos[i] && enOtraMisa[elegidos[i]] && (
              <span className="aviso-mismo-dia">⚠ Ya está asignado a la misa de {enOtraMisa[elegidos[i]]} de este mismo día</span>
            )}
            {f.citas && f.citas.length > 0 && (
              <small className="cita-puesto">
                {f.citas.map((c, k) => <span key={k}>{k > 0 && <b> o bien </b>}{c}</span>)}
                {f.salmo && <> · le sigue: {f.salmo}</>}
                {(f.citas.length > 1 || / o bien /.test(f.salmo ?? "")) && <em> · el sacerdote elige</em>}
              </small>
            )}
            {estado && <span className={f.estado === "cancelada" ? "estado-no-podra" : undefined}>{estado}</span>}
          </div>
        );
      })}
    </>
  );
}
