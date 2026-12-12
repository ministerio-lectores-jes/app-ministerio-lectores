import { supabaseServidor } from "@/lib/supabase";
import {
  agruparPorDia, claveMes, horaMisa, leerMes, mesSiguiente, nombreDia, nombreMes, rangoDelMes,
} from "@/lib/disponibilidad";
import {
  TIPOS_ASIGNABLES, esSuMisaFija, nombresPuesto, puedeOfrecerse, textoCalendario, MAX_NOMBRE_PUESTO,
} from "@/lib/calendario";
import { unaAsignacion } from "@/lib/asignaciones-db";
import { nombreParaSaludo } from "@/lib/integrantes";
import { BotonCopiar } from "../disponibilidad/copiar";
import { asignarMisasFijas, guardarAsignaciones } from "./acciones";
import { PuestosMisa } from "./puestos";

export const dynamic = "force-dynamic";

interface Params { mes?: string; guardada?: string; error?: string; fijas?: string }

interface Persona {
  id: string; nombre: string; apodo: string; tipo: string;
  misa_fija_horario_id: string | null; lee_entre_semana: boolean;
}

interface Puesto {
  id: string; orden: number; nombre: string;
  asignacion: { id: string; persona_id: string; estado: string } | { id: string; persona_id: string; estado: string }[] | null;
}

interface Misa {
  id: string; horario_id: string | null; inicia_en: string; lugar: string; lectores_requeridos: number; cancelada: boolean;
  celebracion: { fecha: string; nombre: string; tipo: string } | null;
  puesto: Puesto[];
}

export default async function Calendario({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { anio, mes } = leerMes(params.mes) ?? mesSiguiente();
  const clave = claveMes(anio, mes);
  const anterior = claveMes(mes === 1 ? anio - 1 : anio, mes === 1 ? 12 : mes - 1);
  const siguiente = claveMes(mes === 12 ? anio + 1 : anio, mes === 12 ? 1 : mes + 1);
  const titulo = nombreMes(anio, mes);
  const { desde, hasta } = rangoDelMes(anio, mes);
  const db = supabaseServidor();

  const [{ data: misasData, error }, { data: personasData }] = await Promise.all([
    db.from("misa")
      .select(`id, horario_id, inicia_en, lugar, lectores_requeridos, cancelada,
        celebracion:celebracion_id ( fecha, nombre, tipo ),
        puesto ( id, orden, nombre, asignacion ( id, persona_id, estado ) )`)
      .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).order("inicia_en"),
    db.from("persona")
      .select("id, nombre, apodo, tipo, misa_fija_horario_id, lee_entre_semana")
      .eq("activo", true).in("tipo", [...TIPOS_ASIGNABLES]).order("apodo"),
  ]);
  const misas = (misasData ?? []) as unknown as Misa[];
  const personas = (personasData ?? []) as Persona[];
  const { data: disp } = misas.length
    ? await db.from("disponibilidad").select("persona_id, misa_id").eq("puede", true).in("misa_id", misas.map((m) => m.id))
    : { data: [] as { persona_id: string; misa_id: string }[] };

  const disponibles = new Map<string, Set<string>>();
  for (const d of disp ?? []) disponibles.set(d.misa_id, (disponibles.get(d.misa_id) ?? new Set()).add(d.persona_id));

  // Cuántas veces lee cada quien en el mes (para repartir parejo).
  const vecesEnMes = new Map<string, number>();
  for (const m of misas) {
    if (m.cancelada) continue;
    for (const p of m.puesto) {
      const a = unaAsignacion(p.asignacion);
      if (!a || a.estado === "cancelada") continue;
      vecesEnMes.set(a.persona_id, (vecesEnMes.get(a.persona_id) ?? 0) + 1);
    }
  }
  const apodo = new Map(personas.map((p) => [p.id, nombreParaSaludo(p)]));
  const etiqueta = (p: Persona) => `${nombreParaSaludo(p)} (${vecesEnMes.get(p.id) ?? 0})`;

  const activas = misas.filter((m) => !m.cancelada);
  const totalPuestos = activas.reduce((s, m) => s + m.lectores_requeridos, 0);
  const cubiertos = activas.reduce((s, m) => s + m.puesto.filter((p) => p.orden <= m.lectores_requeridos && unaAsignacion(p.asignacion)).length, 0);
  const texto = textoCalendario(titulo, activas.map((m) => {
    const nombres = nombresPuesto(m.lectores_requeridos);
    return {
      ...m,
      puestos: nombres.map((nombre, i) => {
        const p = m.puesto.find((x) => x.orden === i + 1);
        const a = p ? unaAsignacion(p.asignacion) : null;
        return { orden: i + 1, nombre: p?.nombre ?? nombre, apodo: a ? apodo.get(a.persona_id) ?? null : null };
      }),
    };
  }));

  return (
    <section>
      <h1>Calendario y asignaciones</h1>
      <div className="fila filtros">
        <a href={`/admin/calendario?mes=${anterior}`}>← Mes anterior</a>
        <strong style={{ textTransform: "capitalize" }}>{titulo}</strong>
        <a href={`/admin/calendario?mes=${siguiente}`}>Mes siguiente →</a>
      </div>

      {error && <p role="alert" className="aviso-error">No se pudo leer el calendario: {error.message}</p>}
      {params.error === "repetido" && <p role="alert" className="aviso-error">Una misma persona quedó dos veces en la misma misa. No se guardó.</p>}
      {params.fijas !== undefined && <p role="status" className="aviso-ok">Listo: {params.fijas} {params.fijas === "1" ? "asignación nueva" : "asignaciones nuevas"} de lectores de misa fija.</p>}

      {misas.length === 0 ? (
        <p>
          Todavía no hay misas en {titulo}. Prepáralo primero en{" "}
          <a href={`/admin/disponibilidad?mes=${clave}`}>Disponibilidad</a>.
        </p>
      ) : (
        <>
          <div className="tarjeta-horario">
            <div className="fila entre">
              <div><strong>{cubiertos} de {totalPuestos}</strong> lecturas asignadas</div>
              <div className="fila">
                <form action={asignarMisasFijas}>
                  <input type="hidden" name="mes" value={clave} />
                  <button type="submit" className="secundario">Asignar lectores de misa fija</button>
                </form>
                <BotonCopiar texto={texto} etiqueta="Copiar calendario para WhatsApp" />
              </div>
            </div>
            <small>
              En cada lista salen primero quienes marcaron ese día. El número entre paréntesis es cuántas veces lee en el mes.
              Al guardar, la app programa sus recordatorios de 15 horas y 1 hora antes.
            </small>
          </div>

          {agruparPorDia(misas).map(([fecha, delDia]) => {
            const dia = nombreDia(fecha);
            const especial = delDia.map((m) => m.celebracion?.nombre).find((n) => n && n !== dia);
            return (
              <div key={fecha} className="dia-misas">
                <h3>{especial ? `${dia} · ${especial}` : dia}</h3>
                {delDia.map((m) => {
                  if (m.cancelada) {
                    return <p key={m.id} className="inactivo"><strong>{horaMisa(m.inicia_en)}</strong> · {m.lugar} · Cancelada</p>;
                  }
                  const pueden = disponibles.get(m.id) ?? new Set<string>();
                  // Lectores de misa fija cuya misa es otra de este mismo día: se pueden elegir, con aviso.
                  const fijosDeOtraMisa = personas.filter((p) => !puedeOfrecerse(p, m) &&
                    delDia.some((o) => o.id !== m.id && !o.cancelada && esSuMisaFija(p, o)));
                  const ofrecibles = [...personas.filter((p) => puedeOfrecerse(p, m)), ...fijosDeOtraMisa];
                  const fijos = ofrecibles.filter((p) => esSuMisaFija(p, m));
                  const marcaron = ofrecibles.filter((p) => !esSuMisaFija(p, m) && !fijosDeOtraMisa.includes(p) && pueden.has(p.id));
                  const otros = ofrecibles.filter((p) => !esSuMisaFija(p, m) && !fijosDeOtraMisa.includes(p) && !pueden.has(p.id));
                  // Quién ya está asignado en otra misa de este día, y a qué hora.
                  const enOtraMisa: Record<string, string> = {};
                  for (const o of delDia) {
                    if (o.id === m.id || o.cancelada) continue;
                    for (const pp of o.puesto) {
                      const a = unaAsignacion(pp.asignacion);
                      if (a && a.estado !== "cancelada") enOtraMisa[a.persona_id] = horaMisa(o.inicia_en);
                    }
                  }
                  const nombres = nombresPuesto(m.lectores_requeridos);
                  const opcion = (x: Persona) => ({
                    id: x.id, texto: enOtraMisa[x.id] ? `${etiqueta(x)} · lee a las ${enOtraMisa[x.id]}` : etiqueta(x),
                  });
                  return (
                    <form key={m.id} id={`misa-${m.id}`} action={guardarAsignaciones} className="tarjeta-horario">
                      <input type="hidden" name="misa" value={m.id} />
                      <input type="hidden" name="mes" value={clave} />
                      <div className="fila entre">
                        <strong>{horaMisa(m.inicia_en)} · {m.lugar}</strong>
                        <span>{pueden.size} {pueden.size === 1 ? "marcó" : "marcaron"} este día</span>
                      </div>
                      {params.guardada === m.id && <p role="status" className="aviso-ok">Guardado.</p>}
                      <PuestosMisa
                        maxNombre={MAX_NOMBRE_PUESTO}
                        enOtraMisa={enOtraMisa}
                        filas={nombres.map((propuesto, i) => {
                          const p = m.puesto.find((x) => x.orden === i + 1);
                          const a = p ? unaAsignacion(p.asignacion) : null;
                          return { orden: i + 1, nombre: p?.nombre ?? propuesto, personaId: a?.persona_id ?? "", estado: a?.estado ?? null };
                        })}
                        grupos={[
                          { etiqueta: "Lector de misa fija", opciones: fijos.map(opcion) },
                          { etiqueta: "Lector de misa fija de otra misa de hoy", opciones: fijosDeOtraMisa.map(opcion) },
                          { etiqueta: "Marcaron este día", opciones: marcaron.map(opcion) },
                          { etiqueta: "No marcaron este día", opciones: otros.map(opcion) },
                          { etiqueta: "Ya no disponibles", opciones: m.puesto
                            .map((x) => unaAsignacion(x.asignacion)?.persona_id)
                            .filter((id): id is string => !!id && !ofrecibles.some((o) => o.id === id))
                            .map((id) => ({ id, texto: apodo.get(id) ?? "Persona inactiva" })) },
                        ]}
                      />
                      <div><button type="submit">Guardar</button></div>
                    </form>
                  );
                })}
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
