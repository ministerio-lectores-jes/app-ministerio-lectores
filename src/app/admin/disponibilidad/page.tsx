import { headers } from "next/headers";
import { supabaseServidor } from "@/lib/supabase";
import {
  TIPOS_LECTOR, agruparPorDia, claveMes, enlaceWhatsApp, fechaLocal, horaMisa, leerMes, mesSiguiente,
  nombreDia, nombreMes, periodoAbierto, rangoDelMes, textoInvitacion, type MisaDelMes, type Periodo,
} from "@/lib/disponibilidad";
import { mostrarCelular, nombreParaSaludo, nombreTipo } from "@/lib/integrantes";
import { agregarMisaEspecial, cambiarCierre, guardarMisa, prepararMes } from "./acciones";
import { BotonCopiar } from "./copiar";

export const dynamic = "force-dynamic";

interface Lector {
  id: string; nombre: string; apodo: string; celular: string; tipo: string; token_acceso: string; acepta_mensajes: boolean;
}

interface Params { mes?: string; listo?: string; error?: string }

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
  const [{ data: misasData }, { data: lectoresData }, { data: respuestas }] = await Promise.all([
    db.from("misa")
      .select("id, inicia_en, lugar, lectores_requeridos, cancelada, grupo, celebracion:celebracion_id ( fecha, nombre )")
      .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString()).order("inicia_en"),
    db.from("persona")
      .select("id, nombre, apodo, celular, tipo, token_acceso, acepta_mensajes")
      .eq("activo", true)
      .or(`tipo.in.(${TIPOS_LECTOR.join(",")}),and(tipo.eq.lector_misa_fija,lee_entre_semana.eq.true)`)
      .order("nombre"),
    db.from("respuesta_disponibilidad").select("persona_id, respondido_en, comentario").eq("periodo_id", periodo.id),
  ]);
  const misas = (misasData ?? []) as unknown as MisaDelMes[];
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
  const respondio = new Map((respuestas ?? []).map((r) => [r.persona_id, r]));
  const apodos = new Map(lectores.map((l) => [l.id, nombreParaSaludo(l)]));

  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const abierto = periodoAbierto(periodo);
  const limite = new Date(periodo.cierra_en).toLocaleDateString("es-MX", { timeZone: "America/Ciudad_Juarez", day: "numeric", month: "long" });
  const contestaron = lectores.filter((l) => respondio.has(l.id)).length;

  return (
    <section>
      <h1>Disponibilidad mensual</h1>
      {selectorMes}

      {params.listo && <p role="status" className="aviso-ok">Listo: se revisaron {params.listo} misas desde los horarios.</p>}
      {params.error === "duplicada" && <p role="alert" className="aviso-error">Ya existe una misa en ese día, hora y lugar.</p>}

      <div className="tarjeta-horario">
        <div className="fila entre">
          <div>
            <strong>{abierto ? "Abierta" : "Cerrada"}</strong> · fecha límite: {limite} ·{" "}
            <strong>{contestaron} de {lectores.length}</strong> lectores ya respondieron
          </div>
          <form action={cambiarCierre} className="fila">
            <input type="hidden" name="id" value={periodo.id} />
            <input type="hidden" name="mes" value={clave} />
            {abierto ? (
              <><input type="hidden" name="cerrar" value="1" /><button type="submit" className="secundario">Cerrar ya</button></>
            ) : (
              <>
                <input type="hidden" name="cerrar" value="0" />
                <input type="date" name="cierra" defaultValue={fechaLocal(new Date(Date.now() + 3 * 86400_000))} aria-label="Nueva fecha límite" />
                <button type="submit" className="secundario">Volver a abrir</button>
              </>
            )}
          </form>
        </div>
      </div>

      <h2>Lectores</h2>
      <p>
        Mientras WhatsApp no esté conectado, toca <strong>Enviar por WhatsApp</strong>: se abre tu WhatsApp con el
        mensaje y su enlace personal ya escritos, y solo presionas enviar.
      </p>
      <div className="tabla-scroll">
        <table className="tabla-tarjetas">
          <thead><tr><th>Lector</th><th>Tipo</th><th>Respondió</th><th>Puede</th><th></th></tr></thead>
          <tbody>
            {lectores.map((l) => {
              const enlace = `${origen}/disponibilidad/${l.token_acceso}`;
              const r = respondio.get(l.id);
              return (
                <tr key={l.id}>
                  <td data-etiqueta="Lector" className="celda-nombre">{l.nombre} <span className="apodo">({l.apodo})</span></td>
                  <td data-etiqueta="Tipo">{nombreTipo(l.tipo)}</td>
                  <td data-etiqueta="Respondió">{r ? "Sí" : "Pendiente"}{r?.comentario ? ` · «${r.comentario}»` : ""}</td>
                  <td data-etiqueta="Puede">{r ? `${porPersona.get(l.id)?.size ?? 0} días` : "—"}</td>
                  <td className="celda-accion">
                    <div className="fila" style={{ justifyContent: "flex-end" }}>
                      <a className="boton" target="_blank" rel="noreferrer"
                        href={enlaceWhatsApp(l.celular, textoInvitacion(nombreParaSaludo(l), titulo, enlace, limite))}
                        title={mostrarCelular(l.celular)}>Enviar por WhatsApp</a>
                      <BotonCopiar texto={enlace} />
                    </div>
                  </td>
                </tr>
              );
            })}
            {lectores.length === 0 && <tr><td colSpan={5}>No hay lectores activos. Agrégalos en Integrantes.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2>Misas de {titulo}</h2>
      <p>Cambia cuántos lectores necesita una misa (por ejemplo, 4 en Navidad) o márcala como cancelada.</p>
      {agruparPorDia(misas).map(([fecha, delDia]) => (
        <div key={fecha} className="dia-misas">
          <h3>{delDia[0].celebracion?.nombre && delDia[0].celebracion.nombre !== nombreDia(fecha)
            ? `${nombreDia(fecha)} · ${delDia[0].celebracion.nombre}` : nombreDia(fecha)}</h3>
          {delDia.map((m) => {
            const pueden = porMisa.get(m.id) ?? [];
            const falta = pueden.length < m.lectores_requeridos;
            return (
              <form key={m.id} action={guardarMisa} className={`fila misa-renglon${m.cancelada ? " inactivo" : ""}`}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="mes" value={clave} />
                <span className="sin-corte"><strong>{horaMisa(m.inicia_en)}</strong> · {m.lugar}</span>
                <label className="fila">Lectores
                  <input type="number" name="lectores_requeridos" min={1} max={12} defaultValue={m.lectores_requeridos} style={{ width: "4.5rem" }} />
                </label>
                <label className="fila"><input type="checkbox" name="cancelada" defaultChecked={m.cancelada} /> Cancelada</label>
                <button type="submit" className="secundario">Guardar</button>
                {m.grupo ? (
                  <span>Lecturas a cargo de <strong>{m.grupo}</strong> (se cambia en Calendario)</span>
                ) : <span className={falta ? "error-campo" : undefined}>
                  Disponibles ese día: {pueden.length} (necesita {m.lectores_requeridos})
                  {pueden.length > 0 && `: ${pueden.map((id) => apodos.get(id) ?? "?").join(", ")}`}
                </span>}
              </form>
            );
          })}
        </div>
      ))}
      {misas.length === 0 && <p>No hay misas en este mes. Revisa los horarios de misa o agrega una especial.</p>}

      <form action={prepararMes} className="fila filtros">
        <input type="hidden" name="mes" value={clave} />
        <input type="hidden" name="cierra" value={fechaLocal(periodo.cierra_en)} />
        <button type="submit" className="secundario">Agregar las misas que falten según los horarios</button>
      </form>

      <h2>Agregar misa especial</h2>
      <form action={agregarMisaEspecial} className="tarjeta-horario nuevo">
        <input type="hidden" name="mes" value={clave} />
        <div className="campos">
          <label className="ancho">Celebración<input name="nombre" placeholder="Por ejemplo: Misa de Nochebuena" /></label>
          <label>Fecha<input type="date" name="fecha" min={`${clave}-01`} max={fechaLocal(new Date(hasta.getTime() - 1))} required /></label>
          <label>Hora<input type="time" name="hora" required /></label>
          <label>Lugar<input name="lugar" defaultValue="Templo" /></label>
          <label>Lectores<input type="number" name="lectores_requeridos" min={1} max={12} defaultValue={4} /></label>
        </div>
        <div><button type="submit">Agregar misa</button></div>
      </form>
    </section>
  );
}
