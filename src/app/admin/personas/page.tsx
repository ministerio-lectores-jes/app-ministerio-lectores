import { supabaseServidor } from "@/lib/supabase";
import {
  TIPOS_INTEGRANTE, mostrarCelular, mostrarCumple, nombreTipo, type Integrante,
} from "@/lib/integrantes";
import type { MinisterioApoyo } from "@/lib/ministerios";

export const dynamic = "force-dynamic";

interface Filtros {
  q?: string;
  tipo?: string;
  ver?: string;
  guardado?: string;
}

export default async function Integrantes({ searchParams }: { searchParams: Promise<Filtros> }) {
  const { q = "", tipo = "", ver = "activos", guardado } = await searchParams;

  let consulta = supabaseServidor().from("persona").select("*").order("nombre");
  const busqueda = q.replace(/[^\p{L}\p{N} ]/gu, "").trim();
  if (busqueda) {
    const digitos = busqueda.replace(/\D/g, "");
    consulta = consulta.or(
      [`nombre.ilike.%${busqueda}%`, `apodo.ilike.%${busqueda}%`, digitos.length >= 3 ? `celular.ilike.%${digitos}%` : ""]
        .filter(Boolean).join(","),
    );
  }
  if (TIPOS_INTEGRANTE.some((t) => t.valor === tipo)) consulta = consulta.eq("tipo", tipo);
  if (ver === "activos") consulta = consulta.eq("activo", true);
  if (ver === "inactivos") consulta = consulta.eq("activo", false);

  const { data, error } = await consulta;
  const lista = (data ?? []) as Integrante[];
  const { data: minData } = await supabaseServidor().from("ministerio_apoyo").select("*").order("nombre");
  const ministerios = (minData ?? []) as MinisterioApoyo[];

  return (
    <section>
      <div className="fila entre">
        <h1>Integrantes</h1>
        <a className="boton" href="/admin/personas/nuevo">+ Agregar integrante</a>
      </div>

      {guardado && <p role="status" className="aviso-ok">Se guardó a {guardado}.</p>}

      <form className="fila filtros" method="get">
        <input name="q" defaultValue={q} placeholder="Buscar por nombre, apodo o celular" aria-label="Buscar" />
        <select name="tipo" defaultValue={tipo} aria-label="Tipo">
          <option value="">Todos los tipos</option>
          {TIPOS_INTEGRANTE.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
        </select>
        <select name="ver" defaultValue={ver} aria-label="Estado">
          <option value="activos">Solo activos</option>
          <option value="inactivos">Solo inactivos</option>
          <option value="todos">Activos e inactivos</option>
        </select>
        <button type="submit">Filtrar</button>
      </form>

      {error && <p role="alert" className="aviso-error">No se pudo leer la lista: {error.message}</p>}

      <p>{lista.length} {lista.length === 1 ? "persona" : "personas"}</p>

      <div className="tabla-scroll">
        <table className="tabla-tarjetas">
          <thead>
            <tr>
              <th>Nombre</th><th>Celular</th><th>Tipo</th><th>Cumpleaños</th>
              <th>WhatsApp</th><th>Estado</th><th></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} className={p.activo ? undefined : "inactivo"}>
                <td data-etiqueta="Nombre" className="celda-nombre">
                  {p.nombre}{p.apodo && <span className="apodo"> ({p.apodo})</span>}
                </td>
                <td data-etiqueta="Celular" className="sin-corte">{mostrarCelular(p.celular)}</td>
                <td data-etiqueta="Tipo">{nombreTipo(p.tipo)}</td>
                <td data-etiqueta="Cumpleaños">{mostrarCumple(p.cumple_dia, p.cumple_mes, p.cumple_anio)}</td>
                <td data-etiqueta="WhatsApp">{p.acepta_mensajes ? "Sí acepta" : "Sin permiso"}</td>
                <td data-etiqueta="Estado">{p.activo ? "Activo" : "Inactivo"}</td>
                <td className="celda-accion"><a href={`/admin/personas/${p.id}`}>Editar</a></td>
              </tr>
            ))}
            {lista.length === 0 && !error && (
              <tr><td colSpan={7}>No hay integrantes con estos filtros.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="fila entre" id="ministerios" style={{ marginTop: "2rem" }}>
        <h2>Ministerios de apoyo</h2>
        <a className="boton" href="/admin/personas/ministerios/nuevo">+ Agregar ministerio de apoyo</a>
      </div>
      <p className="nota">
        Grupos que se encargan de todas las lecturas de algunas misas (por ejemplo, Pastoral Juvenil). El grupo decide
        quiénes leen. Se eligen en Horarios de misa o en Calendario, en &ldquo;¿La cubre otro grupo?&rdquo;.
      </p>
      <div className="tabla-scroll">
        <table className="tabla-tarjetas">
          <thead>
            <tr><th>Grupo</th><th>Responsable</th><th>Celular</th><th>WhatsApp</th><th>Estado</th><th></th></tr>
          </thead>
          <tbody>
            {ministerios.map((m) => (
              <tr key={m.id} className={m.activo ? undefined : "inactivo"}>
                <td data-etiqueta="Grupo" className="celda-nombre">{m.nombre}</td>
                <td data-etiqueta="Responsable">{m.responsable ?? "—"}</td>
                <td data-etiqueta="Celular" className="sin-corte">{m.celular ? mostrarCelular(m.celular) : "—"}</td>
                <td data-etiqueta="WhatsApp">{m.acepta_mensajes ? "Sí acepta" : "Sin permiso"}</td>
                <td data-etiqueta="Estado">{m.activo ? "Activo" : "Inactivo"}</td>
                <td className="celda-accion"><a href={`/admin/personas/ministerios/${m.id}`}>Editar</a></td>
              </tr>
            ))}
            {ministerios.length === 0 && (
              <tr><td colSpan={6}>Todavía no hay ministerios de apoyo.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
