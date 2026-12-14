import { NOMBRE_COLOR, resumenCitas } from "@/lib/lecturas";
import { supabaseServidor } from "@/lib/supabase";
import { agruparPorDia, claveMes, horaMisa, leerMes, mesSiguiente, nombreDia, nombreMes, rangoDelMes } from "@/lib/disponibilidad";
import { faltanEnMisa, nombresPuesto, vecesPorLector, type MisaParaTexto } from "@/lib/calendario";
import { unaAsignacion } from "@/lib/asignaciones-db";
import { nombreParaSaludo } from "@/lib/integrantes";
import { BotonImprimir } from "./imprimir";

export const dynamic = "force-dynamic";

type Asig = { persona_id: string; estado: string };

interface Misa {
  id: string; inicia_en: string; lugar: string; lectores_requeridos: number; cancelada: boolean;
  celebracion: { nombre: string } | null;
  puesto: { orden: number; nombre: string; asignacion: Asig | Asig[] | null }[];
}

/** Reporte del mes para imprimir o guardar en PDF: celebraciones, misas y lectores. */
export default async function ReporteMes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const params = await searchParams;
  const { anio, mes } = leerMes(params.mes) ?? mesSiguiente();
  const clave = claveMes(anio, mes);
  const siguiente = claveMes(mes === 12 ? anio + 1 : anio, mes === 12 ? 1 : mes + 1);
  const titulo = nombreMes(anio, mes);
  const { desde, hasta } = rangoDelMes(anio, mes);
  const db = supabaseServidor();

  const [{ data: misasData, error }, { data: personas }, { data: dias }, { data: lecturas }] = await Promise.all([
    db.from("misa")
      .select(`id, inicia_en, lugar, lectores_requeridos, cancelada,
        celebracion:celebracion_id ( nombre ),
        puesto ( orden, nombre, asignacion ( persona_id, estado ) )`)
      .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).order("inicia_en"),
    db.from("persona").select("id, nombre, apodo"),
    db.from("dia_liturgico").select("fecha, nombre, color").gte("fecha", clave + "-01").lt("fecha", siguiente + "-01"),
    db.from("lectura_dia").select("fecha, misa, orden, cita").gte("fecha", clave + "-01").lt("fecha", siguiente + "-01"),
  ]);
  const misas = ((misasData ?? []) as unknown as Misa[]).filter((m) => !m.cancelada);
  const apodo = new Map((personas ?? []).map((p) => [p.id, nombreParaSaludo(p)]));
  const diaLit = new Map((dias ?? []).map((d) => [d.fecha, d]));

  const conNombres: (MisaParaTexto & { id: string; lectores_requeridos: number; faltan: number })[] = misas.map((m) => {
    const puestos = nombresPuesto(m.lectores_requeridos).map((propuesto, i) => {
      const p = m.puesto.find((x) => x.orden === i + 1);
      const a = p ? unaAsignacion(p.asignacion) : null;
      const quien = a && a.estado !== "cancelada" ? apodo.get(a.persona_id) ?? "Persona inactiva" : null;
      return { orden: i + 1, nombre: p?.nombre ?? propuesto, apodo: quien };
    });
    return { ...m, puestos, faltan: faltanEnMisa({ ...m, puestos: puestos.map((p) => ({ orden: p.orden, persona_id: p.apodo })) }) };
  });
  const veces = vecesPorLector(conNombres);
  const totalPuestos = conNombres.reduce((s, m) => s + m.lectores_requeridos, 0);
  const faltan = conNombres.reduce((s, m) => s + m.faltan, 0);

  return (
    <section className="reporte">
      <div className="fila no-imprimir">
        <a href={`/admin/calendario?mes=${clave}`}>← Volver al calendario</a>
        <BotonImprimir />
      </div>
      <p className="no-imprimir"><small>En el celular o la computadora, elige “Guardar como PDF” en la ventana de impresión.</small></p>

      <header className="reporte-encabezado">
        <h1>Calendario de lectores · {titulo.charAt(0).toUpperCase() + titulo.slice(1)}</h1>
        <p>Ministerio de Lectores · Parroquia Jesús El Salvador</p>
        <p>{conNombres.length} misas · {totalPuestos - faltan} de {totalPuestos} lecturas asignadas{faltan ? ` · faltan ${faltan}` : ""}</p>
      </header>

      {error && <p role="alert" className="aviso-error">No se pudo leer el calendario: {error.message}</p>}
      {!error && conNombres.length === 0 && <p>Todavía no hay misas en {titulo}.</p>}

      {conNombres.length > 0 && (
        <table className="tabla-reporte">
          <thead>
            <tr><th>Día</th><th>Misa</th><th>Lectores</th></tr>
          </thead>
          <tbody>
            {agruparPorDia(conNombres).map(([fecha, delDia]) => {
              const d = diaLit.get(fecha);
              const especial = delDia.map((m) => m.celebracion?.nombre).find((n) => n && n !== nombreDia(fecha));
              const citas = resumenCitas((lecturas ?? []).filter((l) => l.fecha === fecha));
              return delDia.map((m, i) => (
                <tr key={m.id} className={i === 0 ? "inicio-dia" : undefined}>
                  {i === 0 && (
                    <td rowSpan={delDia.length} className="celda-dia">
                      <strong>{nombreDia(fecha)}</strong>
                      {(especial || d?.nombre) && <div>{especial ?? d?.nombre}</div>}
                      {d?.color && <div><small>Color litúrgico: {NOMBRE_COLOR[d.color] ?? d.color}</small></div>}
                      {citas && <div><small>Lecturas: {citas}</small></div>}
                    </td>
                  )}
                  <td>{horaMisa(m.inicia_en)}<div><small>{m.lugar}</small></div></td>
                  <td>
                    {m.puestos.map((p) => (
                      <div key={p.orden}>{p.nombre}: {p.apodo ?? <em>por asignar</em>}</div>
                    ))}
                  </td>
                </tr>
              ));
            })}
          </tbody>
        </table>
      )}

      {veces.length > 0 && (
        <>
          <h2>Lecturas por persona</h2>
          <table className="tabla-reporte resumen">
            <tbody>
              {veces.map(([nombre, n]) => (
                <tr key={nombre}><td>{nombre}</td><td>{n} {n === 1 ? "vez" : "veces"}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
