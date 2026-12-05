import { supabaseServidor } from "@/lib/supabase";
import type { HorarioMisa } from "@/lib/horarios";
import { guardarHorario } from "./acciones";

export const dynamic = "force-dynamic";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function FilaHorario({ h }: { h?: HorarioMisa }) {
  return (
    <tr>
      <td colSpan={7}>
        <form action={guardarHorario} style={{ display: "flex", flexWrap: "wrap", gap: ".5rem", alignItems: "center" }}>
          {h && <input type="hidden" name="id" value={h.id} />}
          <select name="dia_semana" defaultValue={h?.dia_semana ?? 0} aria-label="Día">
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
          <input type="time" name="hora" defaultValue={h?.hora.slice(0, 5)} required aria-label="Hora" />
          <input name="lugar" defaultValue={h?.lugar ?? "Templo"} aria-label="Lugar" />
          <input type="number" name="lectores_requeridos" min={1} max={6} defaultValue={h?.lectores_requeridos ?? 3} aria-label="Lectores" style={{ width: "4rem" }} />
          <input type="date" name="vigente_desde" defaultValue={h?.vigente_desde} aria-label="Vigente desde" />
          <input type="date" name="vigente_hasta" defaultValue={h?.vigente_hasta ?? ""} aria-label="Vigente hasta" />
          <label><input type="checkbox" name="activo" defaultChecked={h?.activo ?? true} /> Activo</label>
          <button type="submit">{h ? "Guardar" : "Agregar"}</button>
        </form>
      </td>
    </tr>
  );
}

export default async function HorariosMisa() {
  const { data, error } = await supabaseServidor()
    .from("horario_misa")
    .select("*")
    .order("dia_semana")
    .order("hora");

  return (
    <section>
      <h1>Horarios de misa</h1>
      <p>
        Horario base de cada semana. Si un horario cambia a partir de cierta fecha, pon la fecha
        &ldquo;vigente hasta&rdquo; en el anterior y agrega el nuevo. Para cambiar solo una fecha concreta,
        edítala en el calendario del mes.
      </p>
      {error && <p role="alert">No se pudo leer la tabla: {error.message}</p>}
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr><th colSpan={7}>Día · Hora · Lugar · Lectores · Vigente desde · Vigente hasta · Activo</th></tr>
          </thead>
          <tbody>
            {(data as HorarioMisa[] | null)?.map((h) => <FilaHorario key={h.id} h={h} />)}
            <FilaHorario />
          </tbody>
        </table>
      </div>
    </section>
  );
}
