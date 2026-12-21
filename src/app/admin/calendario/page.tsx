import { resumenCitas } from "@/lib/lecturas";
import { supabaseServidor } from "@/lib/supabase";
import {
  agruparPorDia, claveMes, enlaceWhatsApp, fechaLocal, horaMisa, leerMes, mesSiguiente, nombreDia, nombreMes, rangoDelMes,
} from "@/lib/disponibilidad";
import {
  TIPOS_ASIGNABLES, celdasDelMes, esSuMisaFija, faltanEnMisa, nombresPuesto, puedeOfrecerse, siguientePendiente,
  textoCalendario, MAX_NOMBRE_PUESTO,
} from "@/lib/calendario";
import { unaAsignacion } from "@/lib/asignaciones-db";
import { nombreParaSaludo } from "@/lib/integrantes";
import { BotonCopiar } from "../disponibilidad/copiar";
import { asignarMisasFijas, guardarDia } from "./acciones";
import { PuestosMisa } from "./puestos";
import { MAX_NOMBRE_GRUPO } from "@/lib/horarios";
import { gruposConocidos } from "@/lib/grupos";
import { textoAvisoGrupo, type MinisterioApoyo } from "@/lib/ministerios";

export const dynamic = "force-dynamic";

interface Params { mes?: string; dia?: string; guardado?: string; error?: string; fijas?: string }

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
  grupo: string | null;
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
      .select(`id, horario_id, inicia_en, lugar, lectores_requeridos, cancelada, grupo,
        celebracion:celebracion_id ( fecha, nombre, tipo ),
        puesto ( id, orden, nombre, asignacion ( id, persona_id, estado ) )`)
      .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).order("inicia_en"),
    db.from("persona")
      .select("id, nombre, apodo, tipo, misa_fija_horario_id, lee_entre_semana")
      .eq("activo", true).in("tipo", [...TIPOS_ASIGNABLES]).order("apodo"),
  ]);
  const misas = (misasData ?? []) as unknown as Misa[];
  const { data: lecturasMes } = await db.from("lectura_dia").select("fecha, misa, orden, cita")
    .gte("fecha", claveMes(anio, mes) + "-01").lt("fecha", siguiente + "-01");
  const citasDe = (fecha: string) => resumenCitas((lecturasMes ?? []).filter((l) => l.fecha === fecha));
  const personas = (personasData ?? []) as Persona[];
  const grupos = await gruposConocidos();
  const { data: minData } = await db.from("ministerio_apoyo").select("*").eq("activo", true);
  const ministerios = (minData ?? []) as MinisterioApoyo[];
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
  const conLectores = activas.filter((m) => !m.grupo);
  const totalPuestos = conLectores.reduce((s, m) => s + m.lectores_requeridos, 0);
  const cubiertos = conLectores.reduce((s, m) => s + m.puesto.filter((p) => p.orden <= m.lectores_requeridos && unaAsignacion(p.asignacion)).length, 0);
  // Misas del mes a cargo de cada grupo, para avisarle a su responsable.
  const misasPorGrupo = new Map<string, { dia: string; hora: string }[]>();
  for (const m of misas) {
    if (m.cancelada || !m.grupo) continue;
    const lista = misasPorGrupo.get(m.grupo) ?? [];
    lista.push({ dia: nombreDia(fechaLocal(m.inicia_en)), hora: horaMisa(m.inicia_en) });
    misasPorGrupo.set(m.grupo, lista);
  }
  const avisosGrupo = [...misasPorGrupo].map(([grupo, lista]) => {
    const min = ministerios.find((x) => x.nombre === grupo);
    return {
      grupo, n: lista.length, responsable: min?.responsable ?? null, id: min?.id ?? null,
      enlace: min?.celular ? enlaceWhatsApp(min.celular, textoAvisoGrupo(min.responsable, grupo, titulo, lista)) : null,
    };
  });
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

  // Lo que falta en cada día (para pintar el calendario).
  const porDia = new Map(agruparPorDia(misas));
  const faltanPorDia = new Map<string, number>();
  for (const [fecha, delDia] of porDia) {
    faltanPorDia.set(fecha, delDia.reduce((s, m) => s + faltanEnMisa({
      ...m,
      puestos: m.puesto.map((p) => {
        const a = unaAsignacion(p.asignacion);
        return { orden: p.orden, persona_id: a?.persona_id ?? null, estado: a?.estado ?? null };
      }),
    }), 0));
  }
  const diaPedido = params.dia && porDia.has(params.dia) ? params.dia : null;
  const diaActual = diaPedido ?? siguientePendiente(faltanPorDia, null) ?? [...porDia.keys()][0] ?? null;
  const despues = diaActual ? siguientePendiente(faltanPorDia, diaActual) : null;
  const delDia = diaActual ? porDia.get(diaActual) ?? [] : [];
  const hoyEspecial = diaActual ? delDia.map((m) => m.celebracion?.nombre).find((n) => n && n !== nombreDia(diaActual)) : null;

  const tarjetaMisa = (m: Misa) => {
    if (m.cancelada) {
      return <p key={m.id} className="inactivo"><strong>{horaMisa(m.inicia_en)}</strong> · {m.lugar} · Cancelada</p>;
    }
    if (m.grupo) {
      return (
        <div key={m.id} className="tarjeta-horario misa-grupo">
          <input type="hidden" name="misa" value={m.id} />
          <strong>{horaMisa(m.inicia_en)} · {m.lugar}</strong>
          <label>
            Las lecturas las cubre
            <input name={`${m.id}:grupo`} list="grupos-conocidos" maxLength={MAX_NOMBRE_GRUPO} defaultValue={m.grupo} />
            <small>Borra el nombre y guarda para que esta misa la cubra el ministerio.</small>
          </label>
        </div>
      );
    }
          const pueden = disponibles.get(m.id) ?? new Set<string>();
          // Lectores de misa fija cuya misa es otra de este mismo día: se pueden elegir, con aviso.
          const fijosDeOtraMisa = personas.filter((p) => !puedeOfrecerse(p, m) &&
            delDia.some((o) => o.id !== m.id && !o.cancelada && esSuMisaFija(p, o)));
          const ofrecibles = [...personas.filter((p) => puedeOfrecerse(p, m)), ...fijosDeOtraMisa];
          const fijos = ofrecibles.filter((p) => esSuMisaFija(p, m));
          const marcaron = ofrecibles.filter((p) => !esSuMisaFija(p, m) && !fijosDeOtraMisa.includes(p) && pueden.has(p.id));
          // Solo se ofrece a quien marcó este día. Si alguien ya estaba asignado sin haberlo marcado,
          // se conserva en su renglón (grupo «No marcó este día») para no borrarlo sin querer.
          const mostrados = [...fijos, ...fijosDeOtraMisa, ...marcaron];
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
      <div key={m.id} className="tarjeta-horario">
        <div className="fila entre">
          <strong>{horaMisa(m.inicia_en)} · {m.lugar}</strong>
          <span>{pueden.size} {pueden.size === 1 ? "marcó" : "marcaron"} este día</span>
        </div>
        <input type="hidden" name="misa" value={m.id} />
        <PuestosMisa
          prefijo={`${m.id}:`}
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
            { etiqueta: "No marcó este día (ya estaba asignado)", opciones: m.puesto
              .map((x) => unaAsignacion(x.asignacion)?.persona_id)
              .filter((id): id is string => !!id && !mostrados.some((o) => o.id === id))
              .map((id) => ({ id, texto: apodo.get(id) ?? "Persona inactiva" })) },
          ]}
        />
        <details className="otro-grupo">
          <summary>¿Esta misa la cubre otro grupo?</summary>
          <label>
            Nombre del grupo
            <input name={`${m.id}:grupo`} list="grupos-conocidos" maxLength={MAX_NOMBRE_GRUPO} placeholder="Ej. Pastoral Juvenil" />
            <small>Solo para este día. Al guardar se quitan los lectores de esta misa.</small>
          </label>
        </details>
      </div>
    );
  };

  const enlaceDia = (fecha: string) => `/admin/calendario?mes=${clave}&dia=${fecha}`;

  return (
    <section>
      <h1>Calendario y asignaciones</h1>
      <datalist id="grupos-conocidos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
      <div className="fila filtros">
        <a href={`/admin/calendario?mes=${anterior}`}>← Mes anterior</a>
        <strong style={{ textTransform: "capitalize" }}>{titulo}</strong>
        <a href={`/admin/calendario?mes=${siguiente}`}>Mes siguiente →</a>
      </div>

      {error && <p role="alert" className="aviso-error">No se pudo leer el calendario: {error.message}</p>}
      {params.error === "repetido" && <p role="alert" className="aviso-error">Una misma persona quedó dos veces en la misma misa. No se guardó.</p>}
      {params.fijas !== undefined && <p role="status" className="aviso-ok">Listo: {params.fijas} {params.fijas === "1" ? "asignación nueva" : "asignaciones nuevas"} de lectores de misa fija.</p>}

      {misas.length === 0 || !diaActual ? (
        <p>
          Todavía no hay misas en {titulo}. Prepáralo primero en{" "}
          <a href={`/admin/disponibilidad?mes=${clave}`}>Disponibilidad</a>.
        </p>
      ) : (
        <div className="calendario-layout">
          <aside>
            <div className="mini-calendario" role="grid" aria-label={`Días de ${titulo}`}>
              {["D", "L", "M", "M", "J", "V", "S"].map((d, i) => <span key={i} className="mini-encabezado">{d}</span>)}
              {celdasDelMes(anio, mes).map((fecha, i) => {
                if (!fecha) return <span key={i} />;
                const numero = Number(fecha.slice(8));
                if (!porDia.has(fecha)) return <span key={fecha} className="mini-dia sin-misa" title="Sin misa">{numero}</span>;
                const faltan = faltanPorDia.get(fecha) ?? 0;
                return (
                  <a key={fecha} href={enlaceDia(fecha)}
                    className={`mini-dia ${faltan ? "pendiente" : "completo"}${fecha === diaActual ? " elegido" : ""}`}
                    title={faltan ? `${nombreDia(fecha)}: faltan ${faltan}` : `${nombreDia(fecha)}: completo`}
                    aria-current={fecha === diaActual ? "date" : undefined}>
                    <span>{numero}</span>
                    <small>{faltan ? `faltan ${faltan}` : "✓"}</small>
                  </a>
                );
              })}
            </div>
            <ul className="mini-leyenda">
              <li><span className="muestra completo">✓</span> Completo</li>
              <li><span className="muestra pendiente">faltan</span> Le faltan lectores</li>
              <li><span className="muestra sin-misa">8</span> Sin misa</li>
            </ul>
            <p><strong>{cubiertos} de {totalPuestos}</strong> lecturas asignadas en el mes</p>
            <form action={asignarMisasFijas}>
              <input type="hidden" name="mes" value={clave} />
              <button type="submit" className="secundario ancho-completo">Asignar lectores de misa fija</button>
            </form>
            <div style={{ marginTop: ".5rem" }}>
              <BotonCopiar texto={texto} etiqueta="Copiar calendario para WhatsApp" />
            </div>
            <a className="boton secundario ancho-completo" style={{ marginTop: ".5rem" }} href={`/admin/calendario/reporte?mes=${clave}`}>
              Reporte del mes en PDF
            </a>
            {avisosGrupo.length > 0 && (
              <div className="avisar-grupos">
                <h3>Avisar a los ministerios de apoyo</h3>
                {avisosGrupo.map((g) => g.enlace ? (
                  <a key={g.grupo} className="boton secundario ancho-completo" href={g.enlace} target="_blank" rel="noopener noreferrer">
                    {g.grupo}: {g.n} {g.n === 1 ? "misa" : "misas"} · avisar a {g.responsable ?? "responsable"}
                  </a>
                ) : (
                  <p key={g.grupo} className="nota">
                    {g.grupo}: {g.n} {g.n === 1 ? "misa" : "misas"}. Para avisarle,{" "}
                    <a href={g.id ? `/admin/personas/ministerios/${g.id}` : "/admin/personas/ministerios/nuevo"}>
                      {g.id ? "agrega el celular de su responsable" : "regístralo en Integrantes"}
                    </a>.
                  </p>
                ))}
              </div>
            )}
          </aside>

          <form action={guardarDia} className="dia-elegido">
            <input type="hidden" name="mes" value={clave} />
            <input type="hidden" name="dia" value={diaActual} />
            {despues && <input type="hidden" name="despues" value={despues} />}
            <h2>{nombreDia(diaActual)}{hoyEspecial ? ` · ${hoyEspecial}` : ""}</h2>
            {citasDe(diaActual) && (
              <p className="lecturas-del-dia">
                📖 Lecturas: {citasDe(diaActual)} · <a href={`/admin/lecturas?dia=${diaActual}`}>ver</a>
              </p>
            )}
            {params.guardado && (
              <p role="status" className="aviso-ok">
                {params.guardado === diaActual ? "Guardado." : `Se guardó el ${nombreDia(params.guardado).toLowerCase()}. Sigue este día.`}
              </p>
            )}
            {delDia.map(tarjetaMisa)}
            <div className="fila botones-dia">
              <button type="submit" name="ir" value="este" className="grande">Guardar este día</button>
              {despues && (
                <button type="submit" name="ir" value="siguiente" className="grande secundario">
                  Guardar e ir al siguiente pendiente →
                </button>
              )}
            </div>
            <small>El número entre paréntesis es cuántas veces lee esa persona en el mes. Al guardar, la app programa sus recordatorios de 24 horas y 1 hora antes.</small>
          </form>
        </div>
      )}
    </section>
  );
}
