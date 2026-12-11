import { supabaseServidor } from "@/lib/supabase";
import { nombreTipo } from "@/lib/integrantes";
import { NOMBRE_ESTADO, estadoAviso, type Aviso } from "@/lib/avisos";
import { ZONA_PARROQUIA } from "@/lib/zona-horaria";

export const dynamic = "force-dynamic";

type FilaAviso = Aviso & { aviso_envio: { estado: string }[] };

function mostrarFecha(iso: string) {
  return new Date(iso).toLocaleString("es-MX", {
    timeZone: ZONA_PARROQUIA, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}

export default async function Avisos({ searchParams }: { searchParams: Promise<{ guardado?: string }> }) {
  const { guardado } = await searchParams;
  const { data, error } = await supabaseServidor()
    .from("aviso")
    .select("*, aviso_envio(estado)")
    .order("programado_para", { ascending: false })
    .limit(100);
  const lista = (data ?? []) as FilaAviso[];
  const ahora = new Date();
  const whatsappListo = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN);

  return (
    <section>
      <div className="fila entre">
        <h1>Avisos</h1>
        <a className="boton" href="/admin/avisos/nuevo">+ Nuevo aviso</a>
      </div>

      {guardado && <p role="status" className="aviso-ok">Se guardó el aviso «{guardado}».</p>}
      {!whatsappListo && (
        <p className="aviso-info">
          WhatsApp todavía no está conectado. Puedes escribir y programar avisos; saldrán en cuanto se conecte
          el número del ministerio (los que tengan hora pasada saldrán en ese momento).
        </p>
      )}
      {error && <p role="alert" className="aviso-error">No se pudo leer la lista: {error.message}</p>}

      <div className="tabla-scroll">
        <table className="tabla-tarjetas">
          <thead>
            <tr><th>Aviso</th><th>Para</th><th>Cuándo</th><th>Estado</th><th>Entregas</th><th></th></tr>
          </thead>
          <tbody>
            {lista.map((a) => {
              const estado = estadoAviso(a, ahora);
              const envios = a.aviso_envio ?? [];
              const enviados = envios.filter((e) => e.estado === "enviado").length;
              const fallidos = envios.filter((e) => e.estado === "fallido").length;
              return (
                <tr key={a.id} className={a.cancelado ? "inactivo" : undefined}>
                  <td data-etiqueta="Aviso" className="celda-nombre">{a.titulo}</td>
                  <td data-etiqueta="Para">{a.tipos.map(nombreTipo).join(", ")}</td>
                  <td data-etiqueta="Cuándo" className="sin-corte">{mostrarFecha(a.programado_para)}</td>
                  <td data-etiqueta="Estado">{NOMBRE_ESTADO[estado]}</td>
                  <td data-etiqueta="Entregas">
                    {envios.length === 0 ? "—" : `${enviados} de ${envios.length}${fallidos ? ` (${fallidos} con error)` : ""}`}
                  </td>
                  <td className="celda-accion">
                    <a href={`/admin/avisos/${a.id}`}>{estado === "programado" ? "Editar" : "Ver"}</a>
                  </td>
                </tr>
              );
            })}
            {lista.length === 0 && !error && (
              <tr><td colSpan={6}>Todavía no hay avisos.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
