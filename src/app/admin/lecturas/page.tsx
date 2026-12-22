import { Cruz } from "../../cruz";
import { supabaseServidor } from "@/lib/supabase";
import { aFechaLocal } from "@/lib/avisos";
import {
  MAX_CITA, NOMBRE_COLOR, agruparPorMisa, enviarTextoCompleto, type DiaLiturgico, type LecturaDia, nombreDeLectura, opcionesDeCita,
} from "@/lib/lecturas";
import { cambiarTextoCompleto, guardarLectura, guardarSantoral } from "./acciones";

export const dynamic = "force-dynamic";

const NOMBRES_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_CORTOS = ["D", "L", "M", "M", "J", "V", "S"];

function fechaLarga(fecha: string) {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString("es-MX", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
}

export default async function Lecturas({ searchParams }: { searchParams: Promise<{ dia?: string; guardado?: string }> }) {
  const params = await searchParams;
  const hoy = aFechaLocal(new Date()).slice(0, 10);
  const pedido = /^\d{4}-\d{2}-\d{2}$/.test(params.dia ?? "") ? params.dia! : hoy;
  const [anio, mes] = pedido.split("-").map(Number);
  const desde = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const finMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const hasta = `${anio}-${String(mes).padStart(2, "0")}-${finMes}`;

  const db = supabaseServidor();
  const [{ data: dias, error }, { data: lecturas }, textoCompleto] = await Promise.all([
    db.from("dia_liturgico").select("fecha, nombre, color, santoral").gte("fecha", desde).lte("fecha", hasta).order("fecha"),
    db.from("lectura_dia").select("*").eq("fecha", pedido).order("misa").order("orden"),
    enviarTextoCompleto(db),
  ]);
  const delMes = (dias ?? []) as DiaLiturgico[];
  const dia = delMes.find((d) => d.fecha === pedido);
  const grupos = agruparPorMisa((lecturas ?? []) as LecturaDia[]);
  const primerDia = new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay();
  const mesAnt = mes === 1 ? `${anio - 1}-12-01` : `${anio}-${String(mes - 1).padStart(2, "0")}-01`;
  const mesSig = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;

  return (
    <section>
      <h1>Lecturas del misal</h1>
      <p>Las lecturas de cada día, tomadas del misal mensual. Elige un día para verlas o corregirlas. Si hay dos lecturas posibles, sepáralas en la cita con «o bien».</p>
      {error && <p role="alert" className="aviso-error">No se pudieron leer las lecturas: {error.message}</p>}

      <div className={`interruptor-texto${textoCompleto ? " prendido" : ""}`}>
        <p>
          <strong>Texto completo para los lectores: {textoCompleto ? "PRENDIDO" : "APAGADO"}.</strong>{" "}
          {textoCompleto
            ? "Los lectores reciben la lectura completa para practicarla."
            : "Los lectores solo reciben la cita. Préndelo cuando la editorial del misal dé permiso por escrito."}
        </p>
        <form action={cambiarTextoCompleto}>
          <input type="hidden" name="valor" value={textoCompleto ? "0" : "1"} />
          <input type="hidden" name="dia" value={pedido} />
          <button type="submit" className="secundario">{textoCompleto ? "Apagar" : "Prender"}</button>
        </form>
      </div>

      <div className="calendario-layout">
        <aside>
          <div className="fila filtros entre">
            <a href={`/admin/lecturas?dia=${mesAnt}`}>←</a>
            <strong style={{ textTransform: "capitalize" }}>{NOMBRES_MES[mes - 1]} {anio}</strong>
            <a href={`/admin/lecturas?dia=${mesSig}`}>→</a>
          </div>
          <div className="mini-calendario" role="grid" aria-label="Días del mes">
            {DIAS_CORTOS.map((d, i) => <span key={i} className="mini-encabezado">{d}</span>)}
            {Array.from({ length: primerDia }, (_, i) => <span key={`v${i}`} />)}
            {Array.from({ length: finMes }, (_, i) => {
              const fecha = `${desde.slice(0, 8)}${String(i + 1).padStart(2, "0")}`;
              const d = delMes.find((x) => x.fecha === fecha);
              if (!d) return <span key={fecha} className="mini-dia sin-misa" title="Sin lecturas cargadas">{i + 1}</span>;
              return (
                <a key={fecha} href={`/admin/lecturas?dia=${fecha}`} title={d.nombre}
                  className={`mini-dia con-lecturas${fecha === pedido ? " elegido" : ""}`}
                  aria-current={fecha === pedido ? "date" : undefined}>
                  <span>{i + 1}</span>
                  <i className={`punto-liturgico color-${d.color}`} aria-label={NOMBRE_COLOR[d.color]} />
                </a>
              );
            })}
          </div>
          {delMes.length === 0 && <p>Todavía no se cargan las lecturas de este mes.</p>}
          <p><small>El puntito es el color litúrgico del día según el misal.</small></p>
        </aside>

        <div className="dia-elegido">
          <h2 style={{ textTransform: "capitalize" }}>{fechaLarga(pedido)}</h2>
          {dia ? (
            <>
              <p>
                <strong>{dia.nombre}</strong> · Color litúrgico: <i className={`punto-liturgico color-${dia.color}`} /> {NOMBRE_COLOR[dia.color]}
              </p>
              <div className="santoral">
                <p>
                  <Cruz className="icono-linea chico" /> <strong>Santoral:</strong> {dia.santoral || <em>sin dato</em>}
                  {params.guardado === "santoral" && <span className="aviso-ok"> Guardado ✓</span>}
                </p>
                <details>
                  <summary>Corregir el santoral</summary>
                  <form action={guardarSantoral} className="fila">
                    <input type="hidden" name="fecha" value={dia.fecha} />
                    <input name="santoral" defaultValue={dia.santoral ?? ""} maxLength={120} aria-label="Santoral del día" />
                    <button type="submit">Guardar</button>
                  </form>
                </details>
              </div>
            </>
          ) : (
            <p>No hay lecturas cargadas para este día.</p>
          )}
          {grupos.map(([misa, lista]) => (
            <div key={misa || "unica"}>
              {misa && <h3>{misa}</h3>}
              {lista.map((l) => (
                <form key={l.id} id={`l-${l.id}`} action={guardarLectura} className="tarjeta-horario tarjeta-lectura">
                  <input type="hidden" name="id" value={l.id} />
                  <input type="hidden" name="fecha" value={l.fecha} />
                  <div className="fila entre">
                    <h4>
                      {nombreDeLectura(l)}
                      {l.omitible && <small> · {l.tipo === "secuencia" ? "opcional" : "el sacerdote puede quitarla"}</small>}
                    </h4>
                    {params.guardado === l.id ? <span className="aviso-ok">Guardado ✓</span> : l.revisado ? <small>Revisada ✓</small> : null}
                  </div>
                  <label>
                    Cita
                    <input name="cita" defaultValue={l.cita} maxLength={MAX_CITA} required />
                  </label>
                  {opcionesDeCita(l.cita).length > 1 && (
                    <div className="dos-opciones">
                      <strong>El Padre elige una de estas:</strong>
                      <ul>{opcionesDeCita(l.cita).map((c) => <li key={c}>{c}</li>)}</ul>
                    </div>
                  )}
                  <details>
                    <summary>Ver o corregir el texto</summary>
                    <textarea name="texto" defaultValue={l.texto ?? ""} rows={14} />
                  </details>
                  <div><button type="submit">Guardar</button></div>
                </form>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
