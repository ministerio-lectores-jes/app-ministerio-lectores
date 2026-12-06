import { supabaseServidor } from "@/lib/supabase";
import type { HorarioMisa } from "@/lib/horarios";
import { guardarHorario } from "./acciones";

export const dynamic = "force-dynamic";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function TarjetaHorario({ h }: { h?: HorarioMisa }) {
  return (
    <form action={guardarHorario} className={`tarjeta-horario${h ? "" : " nuevo"}`}>
      {h ? null : <h2>Agregar horario</h2>}
      {h && <input type="hidden" name="id" value={h.id} />}
      <div className="campos">
        <label>
          Día
          <select name="dia_semana" defaultValue={h?.dia_semana ?? 0}>
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
        <label>
          Hora
          <input type="time" name="hora" defaultValue={h?.hora.slice(0, 5)} required />
        </label>
        <label className="ancho">
          Lugar
          <input name="lugar" defaultValue={h?.lugar ?? "Templo"} />
        </label>
        <label>
          Lectores
          <input type="number" name="lectores_requeridos" min={1} max={6} defaultValue={h?.lectores_requeridos ?? 3} />
          <small>¿Cuántos necesita esta misa?</small>
        </label>
        <label>
          Válido desde
          <input type="date" name="vigente_desde" defaultValue={h?.vigente_desde} />
        </label>
        <label>
          Válido hasta
          <input type="date" name="vigente_hasta" defaultValue={h?.vigente_hasta ?? ""} />
          <small>Vacío = sin fecha de fin</small>
        </label>
      </div>
      <div className="fila">
        <label className="casilla">
          <input type="checkbox" name="activo" defaultChecked={h?.activo ?? true} /> Activo
        </label>
        <button type="submit">{h ? "Guardar cambios" : "Agregar horario"}</button>
      </div>
    </form>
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
        El horario de cada semana. Si un horario cambia a partir de cierta fecha, pon la fecha en
        &ldquo;Válido hasta&rdquo; del horario anterior y agrega el nuevo. Para cambiar solo un día en
        particular, se hará desde el calendario del mes.
      </p>
      {error && <p role="alert" className="aviso-error">No se pudo leer la tabla: {error.message}</p>}
      <div className="lista-horarios">
        {(data as HorarioMisa[] | null)?.map((h) => <TarjetaHorario key={h.id} h={h} />)}
        <TarjetaHorario />
      </div>
    </section>
  );
}
