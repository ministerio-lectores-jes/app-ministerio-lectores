import { supabaseServidor } from "@/lib/supabase";
import { MAX_NOMBRE_GRUPO, type HorarioMisa } from "@/lib/horarios";
import { gruposConocidos } from "@/lib/grupos";
import { borrarHorario, guardarHorario } from "./acciones";

export const dynamic = "force-dynamic";

function hora12(hora: string) {
  const [h, m] = hora.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function TarjetaHorario({ h, dia }: { h?: HorarioMisa; dia: number }) {
  const listaGrupos = "grupos-conocidos";
  return (
    <form action={guardarHorario} id={h ? undefined : "agregar"} className={`tarjeta-horario${h ? "" : " nuevo"}`}>
      {h ? null : <h2>Agregar misa del {DIAS[dia].toLowerCase()}</h2>}
      {h && <input type="hidden" name="id" value={h.id} />}
      <div className="campos">
        <label>
          Día
          <input type="hidden" name="dia_semana" value={h?.dia_semana ?? dia} />
          <span className="dato-fijo">{DIAS[h?.dia_semana ?? dia]}</span>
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
          <input type="number" name="lectores_requeridos" min={1} max={6} defaultValue={h?.lectores_requeridos ?? (dia === 0 ? 3 : 2)} />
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
        <label className="ancho">
          ¿La cubre otro grupo?
          <input name="grupo" list={listaGrupos} maxLength={MAX_NOMBRE_GRUPO} defaultValue={h?.grupo ?? ""} placeholder="Vacío = la cubre el ministerio" />
          <small>Ej. Pastoral Juvenil. Esa misa no pide disponibilidad ni manda recordatorios.</small>
        </label>
      </div>
      <div className="fila">
        <label className="casilla">
          <input type="checkbox" name="activo" defaultChecked={h?.activo ?? true} /> Activo
        </label>
        <button type="submit">{h ? "Guardar cambios" : "Agregar horario"}</button>
        {h && (
          <a href={`/admin/misas?dia=${dia}&borrar=${h.id}#borrar`} className="enlace-borrar">Borrar esta misa</a>
        )}
      </div>
    </form>
  );
}

export default async function HorariosMisa({ searchParams }: { searchParams: Promise<{ dia?: string; cambio?: string; borrar?: string; borrado?: string }> }) {
  const params = await searchParams;
  const pedido = Number(params.dia);
  const dia = Number.isInteger(pedido) && pedido >= 0 && pedido <= 6 ? pedido : 0;

  const { data, error } = await supabaseServidor()
    .from("horario_misa")
    .select("*")
    .order("dia_semana")
    .order("hora");
  const horarios = (data as HorarioMisa[] | null) ?? [];
  const delDia = horarios.filter((h) => h.dia_semana === dia);
  const cuantas = (d: number) => horarios.filter((h) => h.dia_semana === d && h.activo).length;
  const grupos = await gruposConocidos();

  return (
    <section>
      <h1>Horarios de misa</h1>
      <p>
        El horario de cada semana. Si un horario cambia a partir de cierta fecha, pon la fecha en
        &ldquo;Válido hasta&rdquo; del horario anterior y agrega el nuevo. Para cambiar solo un día en
        particular, se hará desde el calendario del mes.
      </p>
      {params.borrado && <p role="status" className="aviso-ok">Listo: se borró la misa.</p>}
      {params.cambio && (
        <p role="status" className="aviso-ok">
          Listo: se cambiaron {params.cambio.split("-")[0]} horarios y {params.cambio.split("-")[1]} misas ya programadas (con sus recordatorios).
        </p>
      )}
      {error && <p role="alert" className="aviso-error">No se pudo leer la tabla: {error.message}</p>}
      <datalist id="grupos-conocidos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
      <div className="horarios-layout">
        <nav className="dias-semana" aria-label="Elige un día de la semana">
          <p className="paso">1. Elige el día</p>
          {DIAS.map((nombre, i) => {
            const n = cuantas(i);
            return (
              <a key={nombre} href={`/admin/misas?dia=${i}`}
                className={`dia-semana${n ? " con-misas" : " sin-misas"}${i === dia ? " elegido" : ""}`}
                aria-current={i === dia ? "page" : undefined}>
                <span>{nombre}</span>
                <small>{n === 0 ? "sin misas" : n === 1 ? "1 misa" : `${n} misas`}</small>
              </a>
            );
          })}
          <a href={`/admin/misas?dia=${dia}#agregar`} className="boton agregar-misa">+ Agregar misa del {DIAS[dia].toLowerCase()}</a>
          <p className="nota-especial">
            ¿Una celebración especial (Navidad, Vigilia Pascual…)? Esa misa se agrega en{" "}
            <a href="/admin/disponibilidad">Disponibilidad</a>, en el mes que toca.
          </p>
        </nav>
        <div className="lista-horarios">
          <p className="paso">2. Revisa o agrega las misas del {DIAS[dia].toLowerCase()}</p>
          {delDia.length === 0 && <p>Todavía no hay misas el {DIAS[dia].toLowerCase()}. Agrégalas abajo.</p>}
          {delDia.map((h) =>
            h.id === params.borrar ? (
              <div key={h.id} id="borrar" className="confirmar-borrar" role="alert">
                <p>
                  <strong>¿Seguro que quieres borrar la misa del {DIAS[dia].toLowerCase()} a las {hora12(h.hora)}?</strong>
                </p>
                <p>
                  También se borran las misas de este horario que ya estén programadas de hoy en adelante, con sus lectores
                  asignados. Las misas pasadas se conservan. Esto no se puede deshacer.
                </p>
                <p>Si solo se suspende por un tiempo, mejor regresa y quita la palomita de &ldquo;Activo&rdquo;.</p>
                <div className="fila">
                  <form action={borrarHorario}>
                    <input type="hidden" name="id" value={h.id} />
                    <input type="hidden" name="dia" value={dia} />
                    <button type="submit" className="peligro">Sí, borrar la misa</button>
                  </form>
                  <a href={`/admin/misas?dia=${dia}`} className="boton">No, regresar</a>
                </div>
              </div>
            ) : (
              <TarjetaHorario key={h.id} h={h} dia={dia} />
            ),
          )}
          <TarjetaHorario key={`nuevo-${dia}`} dia={dia} />
        </div>
      </div>
    </section>
  );
}
