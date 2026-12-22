import { NOMBRE_COLOR } from "@/lib/lecturas";
import { supabaseServidor } from "@/lib/supabase";
import { agruparPorDia, claveMes, fechaLocal, horaMisa, leerMes, mesSiguiente, nombreDia, nombreMes, rangoDelMes } from "@/lib/disponibilidad";
import { esDomingoOFiesta, faltanEnMisa, nombreCortoPuesto, nombresPuesto, vecesPorLector, type MisaParaTexto } from "@/lib/calendario";
import { unaAsignacion } from "@/lib/asignaciones-db";
import { nombreParaSaludo } from "@/lib/integrantes";
import { BotonImprimir, type MisaIncompleta } from "./imprimir";

export const dynamic = "force-dynamic";

type Asig = { persona_id: string; estado: string };

interface Misa {
  id: string; inicia_en: string; lugar: string; lectores_requeridos: number; cancelada: boolean; grupo: string | null;
  celebracion: { nombre: string; tipo: string } | null;
  puesto: { orden: number; nombre: string; asignacion: Asig | Asig[] | null }[];
}

type MisaReporte = MisaParaTexto & { id: string; lectores_requeridos: number; faltan: number };

/** Más lecturas que estas ya no caben en columnas. */
const MAX_COLUMNAS = 5;

const FILTROS = {
  domingos: "Domingos y fiestas",
  todas: "Todas las misas",
} as const;

/** Rol de lecturas del mes para imprimir (sacristía) o guardar en PDF. */
export default async function ReporteMes({ searchParams }: { searchParams: Promise<{ mes?: string; ver?: string }> }) {
  const params = await searchParams;
  const { anio, mes } = leerMes(params.mes) ?? mesSiguiente();
  const ver: keyof typeof FILTROS = params.ver === "todas" ? "todas" : "domingos";
  const clave = claveMes(anio, mes);
  const siguiente = claveMes(mes === 12 ? anio + 1 : anio, mes === 12 ? 1 : mes + 1);
  const titulo = nombreMes(anio, mes);
  const { desde, hasta } = rangoDelMes(anio, mes);
  const db = supabaseServidor();

  const [{ data: misasData, error }, { data: personas }, { data: dias }] = await Promise.all([
    db.from("misa")
      .select(`id, inicia_en, lugar, lectores_requeridos, cancelada, grupo,
        celebracion:celebracion_id ( nombre, tipo ),
        puesto ( orden, nombre, asignacion ( persona_id, estado ) )`)
      .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).order("inicia_en"),
    db.from("persona").select("id, nombre, apodo"),
    db.from("dia_liturgico").select("fecha, nombre, color").gte("fecha", clave + "-01").lt("fecha", siguiente + "-01"),
  ]);
  const todas = ((misasData ?? []) as unknown as Misa[]).filter((m) => !m.cancelada);
  const misas = ver === "todas" ? todas : todas.filter((m) => esDomingoOFiesta(m));
  const apodo = new Map((personas ?? []).map((p) => [p.id, nombreParaSaludo(p)]));
  const diaLit = new Map((dias ?? []).map((d) => [d.fecha, d]));

  const conNombres: MisaReporte[] = misas.map((m) => {
    const puestos = (m.grupo ? [] : nombresPuesto(m.lectores_requeridos)).map((propuesto, i) => {
      const p = m.puesto.find((x) => x.orden === i + 1);
      const a = p ? unaAsignacion(p.asignacion) : null;
      const quien = a && a.estado !== "cancelada" ? apodo.get(a.persona_id) ?? "Persona inactiva" : null;
      return { orden: i + 1, nombre: p?.nombre ?? propuesto, apodo: quien };
    });
    return { ...m, puestos, faltan: faltanEnMisa({ ...m, puestos: puestos.map((p) => ({ orden: p.orden, persona_id: p.apodo })) }) };
  });
  const conLectores = conNombres.filter((m) => !m.grupo);
  // Las misas con muchas lecturas (Vigilia Pascual) van en una lista, para no ensanchar toda la hoja.
  const enLista = (m: MisaReporte) => !m.grupo && m.puestos.length > MAX_COLUMNAS;
  const columnas = Math.max(conNombres.length ? 1 : 0, ...conLectores.map((m) => (enLista(m) ? 3 : m.lectores_requeridos)));
  // Encabezado de cada columna: el nombre más común en ese lugar (1a, Salmo, 2a…).
  const encabezados = Array.from({ length: columnas }, (_, i) => {
    const conteo = new Map<string, number>();
    for (const m of conNombres) {
      if (enLista(m)) continue;
      const p = m.puestos[i];
      if (p) conteo.set(nombreCortoPuesto(p.nombre, i + 1), (conteo.get(nombreCortoPuesto(p.nombre, i + 1)) ?? 0) + 1);
    }
    return [...conteo.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? `Lectura ${i + 1}`;
  });
  const veces = vecesPorLector(conNombres);
  const totalPuestos = conLectores.reduce((s, m) => s + m.lectores_requeridos, 0);
  const faltan = conNombres.reduce((s, m) => s + m.faltan, 0);
  const incompletas: MisaIncompleta[] = conNombres.filter((m) => m.faltan > 0).map((m) => {
    const fecha = fechaLocal(m.inicia_en);
    return { dia: nombreDia(fecha), hora: horaMisa(m.inicia_en), faltan: m.faltan, enlace: `/admin/calendario?mes=${clave}&dia=${fecha}` };
  });
  const enlace = (v: string) => `/admin/calendario/reporte?mes=${clave}&ver=${v}`;

  return (
    <section className="reporte">
      <div className="fila no-imprimir">
        <a href={`/admin/calendario?mes=${clave}`}>← Volver al calendario</a>
        <BotonImprimir incompletas={incompletas} />
      </div>
      <div className="filtro-reporte no-imprimir" role="group" aria-label="Qué misas mostrar">
        {(Object.keys(FILTROS) as (keyof typeof FILTROS)[]).map((k) => (
          <a key={k} href={enlace(k)} className={k === ver ? "elegido" : undefined} aria-current={k === ver ? "true" : undefined}>
            {FILTROS[k]}
          </a>
        ))}
      </div>
      <p className="no-imprimir"><small>
        “Domingos y fiestas” trae las misas del domingo, la del sábado por la tarde y las celebraciones especiales.
        Para el PDF, elige “Guardar como PDF” en la ventana de impresión.
      </small></p>

      <header className="reporte-encabezado">
        <h1>Rol de lecturas · {titulo.charAt(0).toUpperCase() + titulo.slice(1)}</h1>
        <p>Ministerio de Lectores · Parroquia Jesús El Salvador · {FILTROS[ver]}</p>
        <p className="no-imprimir">{conNombres.length} misas · {totalPuestos - faltan} de {totalPuestos} lecturas asignadas{faltan ? ` · faltan ${faltan}` : ""}</p>
      </header>

      {error && <p role="alert" className="aviso-error">No se pudo leer el calendario: {error.message}</p>}
      {!error && conNombres.length === 0 && <p>No hay misas para mostrar en {titulo}.</p>}

      {conNombres.length > 0 && (
        <div className="tabla-scroll">
          <table className="rol-lecturas">
            <thead>
              <tr>
                <th>Día</th><th>Hora</th>
                {encabezados.map((e, i) => <th key={i} className="col-lector">{e}</th>)}
              </tr>
            </thead>
            {agruparPorDia(conNombres).map(([fecha, delDia]) => {
              const d = diaLit.get(fecha);
              const especial = delDia.map((m) => m.celebracion?.nombre).find((n) => n && n !== nombreDia(fecha));
              const [semana, numero] = nombreDia(fecha).split(" ");
              const lugares = new Set(delDia.map((m) => m.lugar));
              return (
                <tbody key={fecha} className={`dia-rol${semana === "Domingo" ? " domingo" : ""}`}>
                  {delDia.map((m, i) => (
                    <tr key={m.id}>
                      {i === 0 && (
                        <th scope="rowgroup" rowSpan={delDia.length} className="celda-dia">
                          <span className="dia-nombre">{semana.toUpperCase()} {numero}</span>
                          {(especial ?? d?.nombre) && <span className="dia-celebracion">{especial ?? d?.nombre}</span>}
                          {d?.color && <span className="dia-color">Color: {NOMBRE_COLOR[d.color] ?? d.color}</span>}
                        </th>
                      )}
                      <td className="celda-hora">
                        {horaMisa(m.inicia_en)}
                        {lugares.size > 1 && <small>{m.lugar}</small>}
                      </td>
                      {m.grupo && <td colSpan={columnas} className="celda-grupo">{m.grupo}</td>}
                      {enLista(m) && (
                        <td colSpan={columnas} className="celda-lista">
                          <ol>{m.puestos.map((p) => <li key={p.orden}><span>{p.nombre}:</span> <strong>{p.apodo ?? "por asignar"}</strong></li>)}</ol>
                        </td>
                      )}
                      {!m.grupo && !enLista(m) && encabezados.map((_, j) => {
                        const p = m.puestos[j];
                        if (!p) return <td key={j} className="celda-lector vacia" />;
                        const otroNombre = nombreCortoPuesto(p.nombre, j + 1) !== encabezados[j];
                        return (
                          <td key={j} className={`celda-lector${p.apodo ? "" : " por-asignar"}`}>
                            {otroNombre && <small>{p.nombre}</small>}
                            {p.apodo ?? "por asignar"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {veces.length > 0 && (
        <div className="no-imprimir">
          <h2>Lecturas por persona</h2>
          <p><small>Solo en pantalla; no sale en la hoja impresa.</small></p>
          <table className="tabla-reporte resumen">
            <tbody>
              {veces.map(([nombre, n]) => (
                <tr key={nombre}><td>{nombre}</td><td>{n} {n === 1 ? "vez" : "veces"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
