import { nombreDeLectura, opcionesDeCita } from "@/lib/lecturas";
import {
  MIN_VIGILIA, MIN_VIGILIA_NORMAL, claveJuego, esVigiliaPascual, etiquetaJuego, lecturaDePuesto, lecturasDeMisa, lecturasParaElegir,
  lecturasParaMisas, salmoQueSigue, secuenciaDe, type LecturaMisa,
} from "@/lib/lecturas-misa";
import { TITULO_CAMBIO } from "@/lib/cambio-lecturas";
import { vistaPrevia } from "@/lib/avisos";
import { whatsappConfigurado } from "@/lib/whatsapp";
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
import { agregarSecuencia, asignarMisasFijas, guardarDia, guardarLecturasVigilia, quitarSecuencia } from "./acciones";
import { PuestosMisa } from "./puestos";
import { LecturasVigilia } from "./vigilia";
import { MAX_NOMBRE_GRUPO } from "@/lib/horarios";
import { gruposConocidos } from "@/lib/grupos";
import { textoAvisoGrupo, type MinisterioApoyo } from "@/lib/ministerios";

export const dynamic = "force-dynamic";

interface Params { mes?: string; dia?: string; guardado?: string; error?: string; fijas?: string; lecturas?: string }

interface Persona {
  id: string; nombre: string; apodo: string; tipo: string;
  misa_fija_horario_id: string | null; lee_entre_semana: boolean;
}

interface Puesto {
  id: string; orden: number; nombre: string; lectura_orden: number | null;
  asignacion: { id: string; persona_id: string; estado: string } | { id: string; persona_id: string; estado: string }[] | null;
}

interface Misa {
  id: string; horario_id: string | null; inicia_en: string; lugar: string; lectores_requeridos: number; cancelada: boolean;
  grupo: string | null; lecturas_fecha: string | null; lecturas_misa: string | null;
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
      .select(`id, horario_id, inicia_en, lugar, lectores_requeridos, cancelada, grupo, lecturas_fecha, lecturas_misa,
        celebracion:celebracion_id ( fecha, nombre, tipo ),
        puesto ( id, orden, nombre, lectura_orden, asignacion ( id, persona_id, estado ) )`)
      .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).order("inicia_en"),
    db.from("persona")
      .select("id, nombre, apodo, tipo, misa_fija_horario_id, lee_entre_semana")
      .eq("activo", true).in("tipo", [...TIPOS_ASIGNABLES]).order("apodo"),
  ]);
  const misas = (misasData ?? []) as unknown as Misa[];
  let lecturasMes: LecturaMisa[] = [];
  let errorLecturas: string | null = null;
  try {
    lecturasMes = await lecturasParaMisas(db, misas.map((m) => m.inicia_en));
  } catch (e) {
    errorLecturas = (e as Error).message;
  }
  const lecturasDe = new Map(misas.map((m) => [m.id, lecturasDeMisa(m, lecturasMes)]));
  const juegoDe = (m: Misa) => lecturasDe.get(m.id)?.juego ?? null;
  /** Vigilia Pascual en la que todavía no se elige qué lecturas se harán. */
  const vigiliaSinElegir = (m: Misa) => {
    const j = juegoDe(m);
    return !!j && esVigiliaPascual(j) && !m.puesto.some((p) => p.lectura_orden);
  };
  const tieneSecuencia = (m: Misa) => {
    const s = secuenciaDe(juegoDe(m));
    return !!s && m.puesto.some((p) => p.lectura_orden === s.orden);
  };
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

  // Lo que hay que decidir sobre las lecturas antes de asignar lectores.
  const ahora = new Date();
  const porDecidir = activas.filter((m) => !m.grupo && new Date(m.inicia_en) > ahora).flatMap((m) => {
    const fecha = fechaLocal(m.inicia_en);
    const s = secuenciaDe(juegoDe(m));
    const que = lecturasDe.get(m.id)?.elegir ? "elige cuáles lecturas se usarán"
      : vigiliaSinElegir(m) ? "elige cuántas lecturas de la Vigilia Pascual se harán"
      : s && !s.omitible && !tieneSecuencia(m) ? "falta agregar la Secuencia" : null;
    return que ? [{ id: m.id, fecha, hora: horaMisa(m.inicia_en), que }] : [];
  });
  const misasConLecturas = delDia.filter((m) => !m.cancelada && !m.grupo);
  // Sin lecturas elegidas en la Vigilia todavía no hay nada que guardar en el paso 2.
  const hayLectores = delDia.some((m) => !m.cancelada && (m.grupo || !vigiliaSinElegir(m)));
  const vigilias = misasConLecturas.filter((m) => { const j = juegoDe(m); return j && esVigiliaPascual(j); });
  const conSecuencia = misasConLecturas.filter((m) => secuenciaDe(juegoDe(m)));
  const sinSecuencia = conSecuencia.filter((m) => !tieneSecuencia(m));
  const secuenciaOpcional = conSecuencia.length > 0 && conSecuencia.every((m) => secuenciaDe(juegoDe(m))!.omitible);

  // Avisos a quienes se quedaron sin lectura en las misas de este día.
  const { data: cambiosData } = delDia.length
    ? await db.from("aviso_cambio").select("id, misa_id, persona_id, texto, estado, persona:persona_id ( nombre, apodo, celular )")
      .in("misa_id", delDia.map((m) => m.id)).order("creado_en")
    : { data: [] };
  const cambios = ((cambiosData ?? []) as unknown as {
    id: string; misa_id: string; persona_id: string; texto: string; estado: string;
    persona: { nombre: string; apodo: string; celular: string };
  }[]).filter((c) => !delDia.find((m) => m.id === c.misa_id)?.puesto // si ya volvió a quedar en la misa, no hay nada que avisar
    .some((p) => { const a = unaAsignacion(p.asignacion); return a?.persona_id === c.persona_id && a.estado !== "cancelada"; }));

  const lectorDe = (p: Puesto | undefined) => {
    const a = p ? unaAsignacion(p.asignacion) : null;
    return a && a.estado !== "cancelada" ? apodo.get(a.persona_id) ?? "un lector" : null;
  };

  const panelVigilia = (m: Misa) => {
    const j = juegoDe(m)!;
    const yaElegidas = !vigiliaSinElegir(m);
    const lista = lecturasParaElegir(j);
    const puestoDe = (orden: number) => m.puesto.find((p) => p.lectura_orden === orden);
    const formulario = (
      <form action={guardarLecturasVigilia} className="panel-lecturas-form">
        <input type="hidden" name="mes" value={clave} />
        <input type="hidden" name="misa" value={m.id} />
        <p>Quita la marca de las que el Padre no quiera que se lean. El salmo lo lleva el mismo lector de cada lectura.</p>
        <LecturasVigilia
          key={m.puesto.map((p) => p.lectura_orden).join()}
          yaElegidas={yaElegidas} minimo={MIN_VIGILIA} normal={MIN_VIGILIA_NORMAL}
          marcadas={lista.filter((l) => !yaElegidas || puestoDe(l.orden)).map((l) => l.orden)}
          lecturas={lista.map((l) => ({
            orden: l.orden, nombre: nombreDeLectura(l), cita: l.cita, salmo: salmoQueSigue(l, j)?.cita ?? null,
            fija: !l.omitible, delAntiguo: l.tipo === "lectura", lector: lectorDe(puestoDe(l.orden)),
          }))}
        />
      </form>
    );
    return (
      <div key={m.id} className="panel-lecturas">
        <h3>Paso 1. ¿Cuáles lecturas se harán en la misa de {horaMisa(m.inicia_en)}?</h3>
        {yaElegidas ? (
          <details>
            <summary>Se harán {m.puesto.length} lecturas. Toca aquí si el Padre cambia el número.</summary>
            {formulario}
          </details>
        ) : formulario}
      </div>
    );
  };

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
          if (vigiliaSinElegir(m)) {
            return (
              <p key={m.id} className="nota"><strong>{horaMisa(m.inicia_en)} · {m.lugar}.</strong> Primero guarda arriba cuáles lecturas se harán; después aparecen aquí los lectores.</p>
            );
          }
          const { juego, opciones, elegir } = lecturasDe.get(m.id)!;
          const elegirLecturas = (
            <label>
              ¿Cuáles lecturas se usarán en esta misa?
              <select name={`${m.id}:lecturas`} defaultValue={m.lecturas_fecha && juego ? claveJuego(juego) : ""}>
                <option value="">{elegir ? "— Elige una —" : "Las que propone la app"}</option>
                {opciones.map((j) => <option key={claveJuego(j)} value={claveJuego(j)}>{etiquetaJuego(j)}</option>)}
              </select>
            </label>
          );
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
        {elegir ? <div className="aviso-falta">{elegirLecturas}</div> : juego && (
          <div className="lecturas-del-dia">
            {juego.fecha !== diaActual && <>Lecturas del {nombreDia(juego.fecha).toLowerCase()} · </>}
            {juego.misa && juego.misa !== "Vigilia Pascual" && <>{juego.misa} · </>}
            <a href={`/admin/lecturas?dia=${juego.fecha}`}>Ver las lecturas de esta misa</a>
            {opciones.length > 1 && !esVigiliaPascual(juego) && (
              <details><summary>¿Se usarán otras lecturas?</summary>{elegirLecturas}</details>
            )}
          </div>
        )}
        <input type="hidden" name="misa" value={m.id} />
        <PuestosMisa
          key={m.puesto.map((p) => `${p.orden}:${p.lectura_orden}`).join()}
          prefijo={`${m.id}:`}
          maxNombre={MAX_NOMBRE_PUESTO}
          enOtraMisa={enOtraMisa}
          filas={nombres.map((propuesto, i) => {
            const p = m.puesto.find((x) => x.orden === i + 1);
            const a = p ? unaAsignacion(p.asignacion) : null;
            const nombre = p?.nombre ?? propuesto;
            const l = lecturaDePuesto({ nombre, lectura_orden: p?.lectura_orden }, juego);
            return {
              orden: i + 1, nombre, personaId: a?.persona_id ?? "", estado: a?.estado ?? null,
              citas: l ? opcionesDeCita(l.cita) : [], salmo: l && juego ? salmoQueSigue(l, juego)?.cita ?? null : null,
            };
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
      {params.error === "pocas" && <p role="alert" className="aviso-error">Son muy pocas lecturas: deja al menos {MIN_VIGILIA} del Antiguo Testamento. No se guardó.</p>}
      {errorLecturas && <p role="alert" className="aviso-error">No se pudieron leer las lecturas del mes: {errorLecturas}</p>}
      {porDecidir.length > 0 && (
        <div className="aviso-falta por-decidir">
          <strong>Antes de asignar, falta decidir:</strong>
          <ul>
            {porDecidir.map((x) => <li key={x.id}><a href={`/admin/calendario?mes=${clave}&dia=${x.fecha}`}>{nombreDia(x.fecha)}, {x.hora}</a>: {x.que}.</li>)}
          </ul>
        </div>
      )}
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

          <div className="dia-elegido">
          <h2>{nombreDia(diaActual)}{hoyEspecial ? ` · ${hoyEspecial}` : ""}</h2>
          {params.lecturas === "ok" && <p role="status" className="aviso-ok">Listo, se guardaron las lecturas. Ahora revisa los lectores.</p>}
          {cambios.length > 0 && (
            <div className="panel-lecturas">
              <h3>Avisos a quienes se quedaron sin lectura</h3>
              <ul className="lista-avisos">
                {cambios.map((c) => {
                  const nombre = nombreParaSaludo(c.persona);
                  const espera = c.estado === "pendiente" && whatsappConfigurado();
                  return (
                    <li key={c.id}>
                      <strong>{nombre}</strong>{" "}
                      {c.estado === "enviado" ? "· aviso enviado por WhatsApp ✓"
                        : espera ? "recibirá el aviso en cuanto pase el horario de silencio (10 p. m. a 7 a. m.)."
                        : <a className="boton secundario" target="_blank" rel="noopener noreferrer"
                            href={enlaceWhatsApp(c.persona.celular, vistaPrevia(nombre, TITULO_CAMBIO, c.texto))}>Avisarle desde mi celular</a>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {vigilias.map(panelVigilia)}
          {conSecuencia.length > 0 && (
            <div className="panel-lecturas">
              <h3>Este día hay Secuencia</h3>
              <p>
                Es un texto que se proclama antes del Evangelio. Ese día es <strong>{secuenciaOpcional ? "opcional: pregúntale al Padre si se hará" : "obligatoria"}</strong>.
              </p>
              {sinSecuencia.length > 0 && (
                <form action={agregarSecuencia}>
                  <input type="hidden" name="mes" value={clave} />
                  <input type="hidden" name="dia" value={diaActual} />
                  {sinSecuencia.map((m) => <label key={m.id} className="fila"><input type="checkbox" name="misa" value={m.id} defaultChecked /> Misa de {horaMisa(m.inicia_en)}</label>)}
                  <button type="submit" className="grande">Agregar la Secuencia a las misas marcadas</button>
                </form>
              )}
              {conSecuencia.filter(tieneSecuencia).map((m) => {
                const lector = lectorDe(m.puesto.find((p) => p.lectura_orden === secuenciaDe(juegoDe(m))!.orden));
                return (
                  <form key={m.id} action={quitarSecuencia} className="fila">
                    <input type="hidden" name="mes" value={clave} />
                    <input type="hidden" name="misa" value={m.id} />
                    <span>✓ La misa de {horaMisa(m.inicia_en)} ya la tiene.</span>
                    <button type="submit" className="secundario">{lector ? `Quitarla y avisar a ${lector}` : "Quitarla"}</button>
                  </form>
                );
              })}
            </div>
          )}
          <form action={guardarDia} className="dia-elegido">
            <input type="hidden" name="mes" value={clave} />
            <input type="hidden" name="dia" value={diaActual} />
            {despues && <input type="hidden" name="despues" value={despues} />}
            {vigilias.length > 0 && <h3>Paso 2. ¿Quién hace cada lectura?</h3>}
            {params.guardado && (
              <p role="status" className="aviso-ok">
                {params.guardado === diaActual ? "Guardado." : `Se guardó el ${nombreDia(params.guardado).toLowerCase()}. Sigue este día.`}
              </p>
            )}
            {delDia.map(tarjetaMisa)}
            {hayLectores && <>
            <div className="fila botones-dia">
              <button type="submit" name="ir" value="este" className="grande">Guardar este día</button>
              {despues && (
                <button type="submit" name="ir" value="siguiente" className="grande secundario">
                  Guardar e ir al siguiente pendiente →
                </button>
              )}
            </div>
            <small>El número entre paréntesis es cuántas veces lee esa persona en el mes. Al guardar, la app programa sus recordatorios de 24 horas y 1 hora antes.</small>
            </>}
          </form>
          </div>
        </div>
      )}
    </section>
  );
}
