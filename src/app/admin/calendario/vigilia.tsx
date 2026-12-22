"use client";

import { useState } from "react";

export interface LecturaVigilia {
  orden: number; nombre: string; cita: string; salmo: string | null; fija: boolean; delAntiguo: boolean;
  /** Lector que la tiene asignada; al quitarla se le avisa. */
  lector: string | null;
}

/** Lista de lecturas de la Vigilia Pascual para marcar cuáles se harán. */
export function LecturasVigilia({ lecturas, marcadas, yaElegidas, minimo, normal }: {
  lecturas: LecturaVigilia[]; marcadas: number[]; yaElegidas: boolean; minimo: number; normal: number;
}) {
  const [elegidas, setElegidas] = useState(() => new Set(marcadas));
  const se = (l: LecturaVigilia) => l.fija || elegidas.has(l.orden);
  const total = lecturas.filter(se).length;
  const antiguo = lecturas.filter((l) => l.delAntiguo && se(l)).length;
  const avisar = lecturas.filter((l) => !se(l) && l.lector).map((l) => l.lector!);
  const cambiar = (orden: number) => setElegidas((prev) => {
    const n = new Set(prev);
    if (!n.delete(orden)) n.add(orden);
    return n;
  });

  return (
    <>
      <ul className="lista-vigilia">
        {lecturas.map((l) => (
          <li key={l.orden} className={se(l) ? undefined : "no-se-lee"}>
            <label>
              <input type="checkbox" name="leer" value={l.orden} checked={se(l)} disabled={l.fija} onChange={() => cambiar(l.orden)} />
              <span>
                <strong>{l.nombre}</strong>{l.fija && <em> · siempre se lee</em>}
                <small>{l.cita}{l.salmo && <> · le sigue: {l.salmo}</>}</small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p role="status"><strong>Se harán {total} lecturas: se necesitan {total} lectores.</strong></p>
      {antiguo < minimo ? (
        <p className="aviso-falta">Son muy pocas: deja al menos {minimo} del Antiguo Testamento.</p>
      ) : antiguo < normal ? (
        <p className="aviso-falta">Lo normal es leer al menos {normal} del Antiguo Testamento. Con {antiguo}, confírmalo con el Padre.</p>
      ) : null}
      {avisar.length > 0 && (
        <p className="aviso-falta">Al guardar, {new Intl.ListFormat("es").format(avisar)} {avisar.length === 1 ? "se queda" : "se quedan"} sin lectura en esta misa y la app prepara el aviso.</p>
      )}
      <div>
        <button type="submit" className="grande" disabled={antiguo < minimo}>
          {yaElegidas ? "Guardar cambios en las lecturas" : "Guardar y seguir con los lectores"}
        </button>
      </div>
    </>
  );
}
