import { headers } from "next/headers";
import { supabaseServidor } from "@/lib/supabase";
import {
  TIPOS_LECTOR, agruparPorDia, claveMes, enlaceWhatsApp, faltanDisponibles, fechaLocal, horaMisa, leerMes, leerPaso,
  mesSiguiente, nombreDia, nombreMes, pasoInicial, periodoAbierto, rangoDelMes, textoPedirAyuda,
  type MisaDelMes, type PasoDisponibilidad, type Periodo,
} from "@/lib/disponibilidad";
import { celdasDelMes } from "@/lib/calendario";
import { unaAsignacion } from "@/lib/asignaciones-db";
import { MAX_NOMBRE_GRUPO } from "@/lib/horarios";
import { gruposConocidos } from "@/lib/grupos";
import { mostrarCelular, nombreParaSaludo, nombreTipo } from "@/lib/integrantes";
import { agregarMisaEspecial, cambiarCierre, enviarDisponibilidadWhatsApp, guardarMisasDelDia, pedirAyudaWhatsApp, prepararMes } from "./acciones";
import { whatsappConfigurado } from "@/lib/whatsapp";
import { DIAS_RECORDATORIO_DISPONIBILIDAD } from "@/lib/envio-whatsapp";
import { BotonCopiar } from "./copiar";

export const dynamic = "force-dynamic";

interface Lector {
  id: string; nombre: string; apodo: string; celular: string; tipo: string; token_acceso: string; acepta_mensajes: boolean;
}

interface Params { mes?: string; listo?: string; error?: string; paso?: string; dia?: string; guardado?: string; enviados?: string; fallidos?: string }

type Misa = MisaDelMes & { puesto: { lectura_orden: number | null; asignacion: { persona_id: string; estado: string } | { persona_id: string; estado: string }[] | null }[] };

const DIAS_CORTOS = ["D", "L", "M", "M", "J", "V", "S"];

export default async function DisponibilidadAdmin({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { anio, mes } = leerMes(params.mes) ?? mesSiguiente();
  const clave = claveMes(anio, mes);
  const anterior = claveMes(mes === 1 ? anio - 1 : anio, mes === 1 ? 12 : mes - 1);
  const siguiente = claveMes(mes === 12 ? anio + 1 : anio, mes === 12 ? 1 : mes + 1);
  const titulo = nombreMes(anio, mes);
  const db = supabaseServidor();

  const { data: periodo } = await db.from("periodo_disponibilidad").select("*").eq("mes", `${clave}-01`).maybeSingle<Periodo>();

  // Fecha límite sugerida: día 25 del mes anterior.
  const limiteSugerido = `${anterior}-25`;

  const selectorMes = (
    <div className="fila filtros">
      <a href={`/admin/disponibilidad?mes=${anterior}`}>← Mes anterior</a>
      <strong style={{ textTransform: "capitalize" }}>{titulo}</strong>
      <a href={`/admin/disponibilidad?mes=${siguiente}`}>Mes siguiente →</a>
    </div>
  );

  if (!periodo) {
    return (
      <section className="angosto">
        <h1>Disponibilidad mensual</h1>
        {selectorMes}
        <p>
          Todavía no se prepara {titulo}. Al prepararlo, la app crea las misas del mes con tus
          horarios de misa y abre la disponibilidad para que cada lector marque en cuáles puede leer.
        </p>
        <form action={prepararMes} className="formulario">
          <input type="hidden" name="mes" value={clave} />
          <label>
            Fecha límite para responder
            <input type="date" name="cierra" defaultValue={limiteSugerido} required />
            <small>Después de esa fecha el enlace ya no acepta respuestas (puedes volver a abrirlo).</small>
          </label>
          <div><button type="submit">Preparar {titulo}</button></div>
        </form>
      </section>
    );
  }

  const { desde, hasta } = rangoDelMes(anio, mes);
  const [{ data: misasData }, { data: lectoresData }, { data: respuestas }, { data: invitaciones }, grupos] = await Promise.all([
    db.from("misa")
      .select("id, inicia_en, lugar, lectores_requeridos, cancelada, grupo, celebracion:celebracion_id ( fecha, nombre ), puesto ( lectura_orden, asignacion ( persona_id, estado ) )")
      .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).order("inicia_en"),
    db.from("persona")
      .select("id, nombre, apodo, celular, tipo, token_acceso, acepta_mensajes")
      .eq("activo", true)
      .or(`tipo.in.(${TIPOS_LECTOR.join(",")}),and(tipo.eq.lector_misa_fija,lee_entre_semana.eq.true)`)
      .order("nombre"),
    db.from("respuesta_disponibilidad").select("persona_id, respondido_en, comentario").eq("periodo_id", periodo.id),
    db.from("invitacion_disponibilidad").select("persona_id, enviado_en, veces").eq("periodo_id", periodo.id),
    gruposConocidos(),
  ]);
  const misas = (misasData ?? []) as unknown as Misa[];
  const lectores = (lectoresData ?? []) as Lector[];
  const { data: disp } = misas.length
    ? await db.from("disponibilidad").select("persona_id, misa_id").eq("puede", true).in("misa_id", misas.map((m) => m.id))
    : { data: [] as { persona_id: string; misa_id: string }[] };

  const porMisa = new Map<string, string[]>();
  const fechaDeMisa = new Map(misas.map((m) => [m.id, fechaLocal(m.inicia_en)]));
  const porPersona = new Map<string, Set<string>>();
  for (const d of disp ?? []) {
    porMisa.set(d.misa_id, [...(porMisa.get(d.misa_id) ?? []), d.persona_id]);
    porPersona.set(d.persona_id, (porPersona.get(d.persona_id) ?? new Set()).add(fechaDeMisa.get(d.misa_id) ?? ""));
  }
  const asignadosDe = (m: Misa) => m.puesto.map((p) => unaAsignacion(p.asignacion))
    .filter((a): a is { persona_id: string; estado: string } => !!a && a.estado !== "cancelada").map((a) => a.persona_id);
  const respondio = new Map((respuestas ?? []).map((r) => [r.persona_id, r]));
  const enviada = new Map((invitaciones ?? []).map((r) => [r.persona_id, r]));
  const apodos = new Map(lectores.map((l) => [l.id, nombreParaSaludo(l)]));

  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const abierto = periodoAbierto(periodo);
  const limite = new Date(periodo.cierra_en).toLocaleDateString("es-MX", { timeZone: "America/Ciudad_Juarez", weekday: "long", day: "numeric", month: "long" });
  const contestaron = lectores.filter((l) => respondio.has(l.id)).length;
  const pendientes = lectores.filter((l) => !respondio.has(l.id));
  const yaRespondieron = lectores.filter((l) => respondio.has(l.id));
  const api = whatsappConfigurado();
  const pendientesApi = pendientes.filter((l) => l.acepta_mensajes);

  const porDia = new Map(agruparPorDia(misas));
  const faltanPorDia = new Map<string, number>();
  for (const [fecha, delDia] of porDia) {
    faltanPorDia.set(fecha, delDia.reduce((s, m) => s + faltanDisponibles(m, porMisa.get(m.id) ?? [], asignadosDe(m)), 0));
  }
  const diasQueFaltan = [...faltanPorDia.entries()].filter(([, f]) => f > 0).map(([d]) => d).sort();

  const paso: PasoDisponibilidad = leerPaso(params.paso) ?? pasoInicial(abierto, contestaron, enviada.size);
  const diaPedido = params.dia && porDia.has(params.dia) ? params.dia : null;
  const diaActual = diaPedido ?? (paso === 3 ? diasQueFaltan[0] : null) ?? [...porDia.keys()][0] ?? null;
  const delDia = diaActual ? porDia.get(diaActual) ?? [] : [];
  const url = (p: number, extra = "") => `/admin/disponibilidad?mes=${clave}&paso=${p}${extra}`;
  const ultimoDia = fechaLocal(new Date(hasta.getTime() - 1));

  const pasos = [
    { n: 1, titulo: "Misas del mes", detalle: `${misas.filter((m) => !m.cancelada).length} misas en ${porDia.size} días` },
    { n: 2, titulo: "Pedir disponibilidad", detalle: `${contestaron} de ${lectores.length} respondieron` },
    { n: 3, titulo: "¿Alcanzan?", detalle: diasQueFaltan.length ? `faltan lectores en ${diasQueFaltan.length} ${diasQueFaltan.length === 1 ? "día" : "días"}` : "alcanzan todos los días" },
  ];

  const miniCalendario = (modo: "misas" | "alcanzan") => (
    <div className="mini-calendario" role="grid" aria-label={`Días de ${titulo}`}>
      {DIAS_CORTOS.map((d, i) => <span key={i} className="mini-encabezado">{d}</span>)}
      {celdasDelMes(anio, mes).map((fecha, i) => {
        if (!fecha) return <span key={i} />;
        const numero = Number(fecha.slice(8));
        const del = porDia.get(fecha);
        if (!del) return <span key={fecha} className="mini-dia sin-misa" title="Sin misa">{numero}</span>;
        const elegido = fecha === diaActual ? " elegido" : "";
        if (modo === "misas") {
          const n = del.filter((m) => !m.cancelada).length;
          return (
            <a key={fecha} href={url(1, `&dia=${fecha}`)} className={`mini-dia neutro${elegido}`} aria-current={elegido ? "date" : undefined}>
              <span>{numero}</span><small>{n === 1 ? "1 misa" : `${n} misas`}</small>
            </a>
          );
        }
        const faltan = faltanPorDia.get(fecha) ?? 0;
        return (
          <a key={fecha} href={url(3, `&dia=${fecha}`)} className={`mini-dia ${faltan ? "pendiente" : "completo"}${elegido}`}
            title={faltan ? `${nombreDia(fecha)}: faltan ${faltan}` : `${nombreDia(fecha)}: alcanzan`} aria-current={elegido ? "date" : undefined}>
            <span>{numero}</span><small>{faltan ? `faltan ${faltan}` : "✓"}</small>
          </a>
        );
      })}
    </div>
  );

  const tituloDia = (fecha: string, del: Misa[]) => {
    const especial = del.map((m) => m.celebracion?.nombre).find((n) => n && n !== nombreDia(fecha));
    return `${nombreDia(fecha)}${especial ? ` · ${especial}` : ""}`;
  };

  return (
    <section className="disponibilidad">
      <h1>Disponibilidad · <span style={{ textTransform: "capitalize" }}>{titulo}</span></h1>
      {selectorMes}

      {params.listo && <p role="status" className="aviso-ok">Listo: se revisaron {params.listo} misas desde los horarios.</p>}
      {params.enviados !== undefined && (
        <p role="status" className={Number(params.fallidos) ? "aviso-error" : "aviso-ok"}>
          {Number(params.enviados) === 1 ? "Se envió 1 mensaje" : `Se enviaron ${Number(params.enviados) || 0} mensajes`} por WhatsApp.
          {Number(params.fallidos) > 0 && ` ${params.fallidos} no se pudieron enviar (revisa que el celular esté bien escrito).`}
        </p>
      )}
      {params.error === "duplicada" && <p role="alert" className="aviso-error">Ya existe una misa en ese día, hora y lugar.</p>}

      <div className="estado-disponibilidad">
        <div>
          {abierto ? <><strong>Abierta</strong> hasta el {limite}</> : <><strong>Cerrada</strong>: el enlace ya no acepta respuestas</>}
        </div>
        <form action={cambiarCierre} className="fila">
          <input type="hidden" name="id" value={periodo.id} />
          <input type="hidden" name="mes" value={clave} />
          <input type="hidden" name="paso" value={paso} />
          {abierto ? (
            <><input type="hidden" name="cerrar" value="1" /><button type="submit" className="secundario">Cerrar ya</button></>
          ) : (
            <>
              <input type="hidden" name="cerrar" value="0" />
              <label className="fila">Nueva fecha límite
                <input type="date" name="cierra" defaultValue={fechaLocal(new Date(Date.now() + 3 * 86400_000))} />
              </label>
              <button type="submit" className="secundario">Volver a abrir</button>
            </>
          )}
        </form>
      </div>

      <nav className="pasos-disponibilidad" aria-label="Pasos">
        {pasos.map((p) => (
          <a key={p.n} href={url(p.n)} className={p.n === paso ? "activo" : undefined} aria-current={p.n === paso ? "step" : undefined}>
            <b>{p.n}</b><span>{p.titulo}<small>{p.detalle}</small></span>
          </a>
        ))}
      </nav>

      {paso === 1 && (
        misas.length === 0 || !diaActual ? (
          <div>
            <p>No hay misas en este mes. Revisa los horarios de misa y presiona el botón de abajo.</p>
            <form action={prepararMes}>
              <input type="hidden" name="mes" value={clave} />
              <input type="hidden" name="cierra" value={fechaLocal(periodo.cierra_en)} />
              <button type="submit" className="secundario">Agregar las misas que falten según los horarios</button>
            </form>
          </div>
        ) : (
          <div className="calendario-layout">
            <aside>
              {miniCalendario("misas")}
              <p className="nota">Toca un día para ver y ajustar sus misas.</p>
              <form action={prepararMes}>
                <input type="hidden" name="mes" value={clave} />
                <input type="hidden" name="cierra" value={fechaLocal(periodo.cierra_en)} />
                <button type="submit" className="secundario ancho-completo">Agregar las misas que falten según los horarios</button>
              </form>
            </aside>
            <div>
              <h2>{tituloDia(diaActual, delDia)}</h2>
              {params.guardado && <p role="status" className="aviso-ok">Guardado.</p>}
              <form action={guardarMisasDelDia}>
                <input type="hidden" name="mes" value={clave} />
                <input type="hidden" name="dia" value={diaActual} />
                {delDia.map((m) => (
                  <div key={m.id} className={`misa-dia${m.cancelada ? " inactivo" : ""}`}>
                    <input type="hidden" name="misa" value={m.id} />
                    <strong className="sin-corte">{horaMisa(m.inicia_en)} · {m.lugar}</strong>
                    {m.puesto.some((p) => p.lectura_orden) ? (
                      <span>Lectores: <strong>{m.lectores_requeridos}</strong> · <a href={`/admin/calendario?mes=${clave}&dia=${diaActual}`}>se cambia en Calendario</a></span>
                    ) : (
                      <label className="fila">Lectores
                        <input type="number" name={`${m.id}:lectores`} min={1} max={12} defaultValue={m.lectores_requeridos} style={{ width: "4.5rem" }} />
                      </label>
                    )}
                    <label className="fila"><input type="checkbox" name={`${m.id}:cancelada`} defaultChecked={m.cancelada} /> Cancelada</label>
                    <label className="fila">¿La cubre otro grupo?
                      <input name={`${m.id}:grupo`} list="grupos-conocidos" maxLength={MAX_NOMBRE_GRUPO} defaultValue={m.grupo ?? ""}
                        placeholder="Vacío = el ministerio" style={{ width: "12rem" }} />
                    </label>
                  </div>
                ))}
                <datalist id="grupos-conocidos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
                <div className="fila botones-dia"><button type="submit" className="grande">Guardar este día</button></div>
              </form>
              <details className="misa-especial" open={params.error === "duplicada"}>
                <summary className="boton secundario">+ Misa especial este día</summary>
                <form action={agregarMisaEspecial} className="tarjeta-horario nuevo">
                  <input type="hidden" name="mes" value={clave} />
                  <div className="campos">
                    <label className="ancho">Celebración<input name="nombre" placeholder="Por ejemplo: Misa de Nochebuena" /></label>
                    <label>Fecha<input type="date" name="fecha" min={`${clave}-01`} max={ultimoDia} defaultValue={diaActual} required /></label>
                    <label>Hora<input type="time" name="hora" required /></label>
                    <label>Lugar<input name="lugar" defaultValue="Templo" /></label>
                    <label>Lectores<input type="number" name="lectores_requeridos" min={1} max={12} defaultValue={4} /></label>
                  </div>
                  <div><button type="submit">Agregar misa</button></div>
                </form>
              </details>
              <p className="nota">Ejemplo: en Navidad cambias “Lectores” a 4; para la Vigilia Pascual agregas una misa especial y en Calendario eliges cuáles lecturas se harán.</p>
            </div>
          </div>
        )
      )}

      {paso === 2 && (
        <div className="angosto-medio">
          <p><strong>{contestaron} de {lectores.length} lectores ya respondieron</strong></p>
          <div className="avance" role="progressbar" aria-valuemin={0} aria-valuemax={lectores.length} aria-valuenow={contestaron}>
            <i style={{ width: `${lectores.length ? Math.round((contestaron / lectores.length) * 100) : 0}%` }} />
          </div>
          {api ? (
            <>
              <p className="nota">
                Los mensajes salen solos desde el WhatsApp del ministerio, con el botón «Marcar mis días».
                {DIAS_RECORDATORIO_DISPONIBILIDAD} días antes del cierre, la app le recuerda una vez a quien no haya respondido.
                {!abierto && " La disponibilidad está cerrada: vuelve a abrirla arriba para que puedan responder."}
              </p>
              {abierto && pendientesApi.length > 0 && (
                <form action={enviarDisponibilidadWhatsApp}>
                  <input type="hidden" name="mes" value={clave} />
                  <input type="hidden" name="periodo" value={periodo.id} />
                  <button type="submit" className="grande-b">
                    Enviar por WhatsApp a {pendientesApi.length === 1 ? "1 lector que falta" : `los ${pendientesApi.length} que faltan`}
                  </button>
                </form>
              )}
            </>
          ) : (
            <p className="nota">
              Toca el botón: se abre tu WhatsApp con el mensaje y su enlace personal ya escritos; solo presionas enviar.
              {!abierto && " La disponibilidad está cerrada: vuelve a abrirla arriba para que puedan responder."}
            </p>
          )}

          <h2>Faltan de responder ({pendientes.length})</h2>
          {pendientes.length === 0 && <p className="aviso-ok">¡Todos respondieron! Sigue con el paso 3.</p>}
          {pendientes.map((l) => {
            const inv = enviada.get(l.id);
            const cuando = inv && new Date(inv.enviado_en).toLocaleDateString("es-MX", { timeZone: "America/Ciudad_Juarez", day: "numeric", month: "short" });
            return (
              <div key={l.id} className="lector-pendiente">
                <div>
                  <strong>{nombreParaSaludo(l)}</strong>
                  <small>{nombreTipo(l.tipo)} · {inv ? `enviado el ${cuando}${inv.veces > 1 ? ` (${inv.veces} veces)` : ""}` : "aún no se le envía"}</small>
                </div>
                <div className="fila">
                  {api && l.acepta_mensajes ? (
                    <form action={enviarDisponibilidadWhatsApp}>
                      <input type="hidden" name="mes" value={clave} />
                      <input type="hidden" name="periodo" value={periodo.id} />
                      <input type="hidden" name="persona" value={l.id} />
                      <button type="submit" className={`grande-b${inv ? " recordar" : ""}`} title={mostrarCelular(l.celular)} disabled={!abierto}>
                        {inv ? "Recordar" : "Enviar"}
                      </button>
                    </form>
                  ) : (
                    <a className={`boton grande-b${inv ? " recordar" : ""}`} target="_blank" rel="noreferrer"
                      href={`/admin/disponibilidad/enviar?persona=${l.id}&periodo=${periodo.id}`}
                      title={api ? "No ha aceptado mensajes automáticos: se abre tu WhatsApp" : mostrarCelular(l.celular)}>
                      {inv ? "Recordar por WhatsApp" : "Enviar por WhatsApp"}{api ? " (desde mi celular)" : ""}
                    </a>
                  )}
                  <BotonCopiar texto={`${origen}/disponibilidad/${l.token_acceso}`} etiqueta="Copiar enlace" />
                </div>
              </div>
            );
          })}

          <details className="ya-respondieron" open={pendientes.length === 0}>
            <summary>Ya respondieron ({yaRespondieron.length}) · toca para ver</summary>
            <ul>
              {yaRespondieron.map((l) => {
                const r = respondio.get(l.id);
                const dias = porPersona.get(l.id)?.size ?? 0;
                return (
                  <li key={l.id}>
                    <strong>{nombreParaSaludo(l)}</strong> · puede {dias} {dias === 1 ? "día" : "días"}
                    {r?.comentario ? <> · «{r.comentario}»</> : null}
                    {" "}<BotonCopiar texto={`${origen}/disponibilidad/${l.token_acceso}`} etiqueta="Copiar su enlace" />
                  </li>
                );
              })}
            </ul>
          </details>
          {lectores.length === 0 && <p>No hay lectores activos. Agrégalos en Integrantes.</p>}
        </div>
      )}

      {paso === 3 && (
        misas.length === 0 || !diaActual ? <p>No hay misas en este mes.</p> : (
          <div className="calendario-layout">
            <aside>
              {miniCalendario("alcanzan")}
              <ul className="mini-leyenda">
                <li><span className="muestra completo">✓</span> Alcanzan los disponibles</li>
                <li><span className="muestra pendiente">faltan</span> Faltan disponibles</li>
                <li><span className="muestra sin-misa">8</span> Sin misa</li>
              </ul>
            </aside>
            <div>
              <h2>{tituloDia(diaActual, delDia)}</h2>
              {delDia.map((m) => {
                if (m.cancelada) return <p key={m.id} className="inactivo"><strong>{horaMisa(m.inicia_en)}</strong> · {m.lugar} · Cancelada</p>;
                if (m.grupo) return (
                  <div key={m.id} className="misa-alcanza"><strong>{horaMisa(m.inicia_en)} · {m.lugar}</strong> · Lecturas: <strong>{m.grupo}</strong></div>
                );
                const pueden = porMisa.get(m.id) ?? [];
                const asignados = asignadosDe(m);
                const faltan = faltanDisponibles(m, pueden, asignados);
                const conocidos = new Set([...pueden, ...asignados]);
                const otros = lectores.filter((l) => !conocidos.has(l.id));
                return (
                  <div key={m.id} className="misa-alcanza">
                    <div className="fila entre">
                      <strong>{horaMisa(m.inicia_en)} · {m.lugar}</strong>
                      <span className={faltan ? "texto-falta" : "texto-alcanza"}>
                        Necesita {m.lectores_requeridos} · {faltan ? `pueden ${m.lectores_requeridos - faltan}` : "alcanzan"}
                      </span>
                    </div>
                    <p className="quienes">
                      Pueden ese día: {conocidos.size ? [...conocidos].map((id) => <b key={id}>{apodos.get(id) ?? "Lector de misa fija"}</b>) : <em>nadie todavía</em>}
                    </p>
                    {faltan > 0 && (
                      <details className="pedir-ayuda">
                        <summary className="boton">Pedir ayuda por WhatsApp</summary>
                        {api ? (
                          <form action={pedirAyudaWhatsApp}>
                            <input type="hidden" name="mes" value={clave} />
                            <input type="hidden" name="dia" value={diaActual} />
                            <input type="hidden" name="misa" value={m.id} />
                            <p className="nota">
                              Marca a quién pedirle ayuda. Le llega un mensaje con los botones «Sí puedo» y «No puedo»;
                              el primero que diga que sí queda asignado y confirmado solo.
                            </p>
                            <ul>
                              {otros.map((l) => (
                                <li key={l.id}>
                                  {l.acepta_mensajes ? (
                                    <label className="fila"><input type="checkbox" name="persona" value={l.id} /> {nombreParaSaludo(l)}</label>
                                  ) : (
                                    <a target="_blank" rel="noreferrer"
                                      href={enlaceWhatsApp(l.celular, textoPedirAyuda(nombreParaSaludo(l), nombreDia(diaActual), horaMisa(m.inicia_en)))}>
                                      {nombreParaSaludo(l)} (desde mi celular)
                                    </a>
                                  )}
                                  <small> · {respondio.has(l.id) ? "no marcó este día" : "aún no responde"}</small>
                                </li>
                              ))}
                            </ul>
                            <button type="submit">Enviar a los marcados</button>
                          </form>
                        ) : (
                          <>
                            <p className="nota">Elige a quién escribirle; se abre tu WhatsApp con el mensaje ya escrito.</p>
                            <ul>
                              {otros.map((l) => (
                                <li key={l.id}>
                                  <a target="_blank" rel="noreferrer"
                                    href={enlaceWhatsApp(l.celular, textoPedirAyuda(nombreParaSaludo(l), nombreDia(diaActual), horaMisa(m.inicia_en)))}>
                                    {nombreParaSaludo(l)}
                                  </a>
                                  <small> · {respondio.has(l.id) ? "no marcó este día" : "aún no responde"}</small>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </details>
                    )}
                  </div>
                );
              })}
              {pendientes.length > 0 && (
                <p className="nota">Aún no responden: {pendientes.map((l) => nombreParaSaludo(l)).join(", ")}. Puedes recordarles en el <a href={url(2)}>paso 2</a>.</p>
              )}
              <div className="pasar-asignar">
                {diasQueFaltan.length > 0 && (
                  <p className="aviso-falta">
                    Faltan lectores en {diasQueFaltan.length} {diasQueFaltan.length === 1 ? "día" : "días"}:{" "}
                    {diasQueFaltan.map((d) => Number(d.slice(8))).join(", ")}. Puedes pedir ayuda o asignarlos a mano en Calendario.
                  </p>
                )}
                <a className="boton grande-b" href={`/admin/calendario?mes=${clave}`}>Pasar a asignar →</a>
              </div>
            </div>
          </div>
        )
      )}
    </section>
  );
}
