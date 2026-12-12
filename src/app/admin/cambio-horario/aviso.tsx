import { supabaseServidor } from "@/lib/supabase";
import { fechaEnPalabras, proximoCambio } from "@/lib/cambio-horario";
import { aFechaLocal } from "@/lib/avisos";
import { aplicarCambioDeHorario } from "./acciones";

const hora12 = (h: string) => (h === "19:00" ? "7:00 p. m." : "6:00 p. m.");

/** Recuadro que aparece 30 días antes del cambio de horario de verano o de invierno. */
export async function AvisoCambioHorario() {
  const hoy = aFechaLocal(new Date()).slice(0, 10);
  const cambio = proximoCambio(hoy);
  if (!cambio) return null;

  const db = supabaseServidor();
  const { data } = await db.from("horario_misa").select("dia_semana, hora, vigente_desde, vigente_hasta").eq("activo", true);
  const filas = data ?? [];
  const yaCambiado = filas.some((h) => h.hora.startsWith(cambio.a) && h.vigente_desde === cambio.fecha);
  const pendientes = filas.filter((h) => h.dia_semana !== 0 && h.hora.startsWith(cambio.de) && (!h.vigente_hasta || h.vigente_hasta >= cambio.fecha)).length;

  return (
    <div className="aviso-cambio-horario" role="note">
      <p>
        <strong>⏰ El {fechaEnPalabras(cambio.fecha)} empieza el horario de {cambio.tipo}.</strong>{" "}
        La misa entre semana de las {hora12(cambio.de)} pasa a las {hora12(cambio.a)}.
      </p>
      <ol>
        <li>
          {pendientes > 0 ? (
            <form action={aplicarCambioDeHorario} className="fila">
              <input type="hidden" name="fecha" value={cambio.fecha} />
              <span>Cambiar el horario en la app ({pendientes} {pendientes === 1 ? "misa" : "misas"} de la semana).</span>
              <button type="submit">Cambiar a las {hora12(cambio.a)}</button>
            </form>
          ) : yaCambiado ? (
            <span>✓ El horario ya está cambiado a partir de esa fecha.</span>
          ) : (
            <span>No hay misas entre semana a las {hora12(cambio.de)} en los horarios; no hay nada que cambiar.</span>
          )}
        </li>
        <li>
          Avisar a los lectores: <a href={`/admin/avisos/nuevo?cambio=${cambio.fecha}`}>preparar el aviso</a> (ya va escrito, solo revísalo).
        </li>
      </ol>
    </div>
  );
}
