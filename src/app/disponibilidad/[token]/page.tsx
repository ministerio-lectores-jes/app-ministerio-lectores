import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase";
import {
  agruparPorDia, nombreDia, nombreMes, rangoDelMes, type MisaDelMes, type Periodo,
} from "@/lib/disponibilidad";
import { nombreParaSaludo } from "@/lib/integrantes";
import { pideDisponibilidad, type MisaAsignable } from "@/lib/calendario";
import { firmaValida, nombreCookie, secretoVerificacion } from "@/lib/verificacion-lector";
import { guardarDisponibilidad, verificarLector } from "./acciones";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

export default async function Disponibilidad({
  params, searchParams,
}: { params: Promise<{ token: string }>; searchParams: Promise<{ guardado?: string; cerrado?: string; error?: string }> }) {
  const { token } = await params;
  const { guardado, cerrado, error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();

  const db = supabaseServidor();
  const { data: persona } = await db.from("persona").select("id, nombre, apodo, tipo, misa_fija_horario_id, lee_entre_semana, celular")
    .eq("token_acceso", token).eq("activo", true).maybeSingle();
  if (!persona) notFound();
  const saludo = nombreParaSaludo(persona);

  // El mes abierto más próximo.
  const { data: periodo } = await db.from("periodo_disponibilidad").select("*")
    .eq("cerrado", false).gt("cierra_en", new Date().toISOString())
    .order("mes").limit(1).maybeSingle<Periodo>();

  if (!periodo) {
    return (
      <section className="angosto">
        <h1>Hola, {saludo}</h1>
        {cerrado && <p className="aviso-error">La disponibilidad de ese mes ya se cerró.</p>}
        <p>Por ahora no hay ningún mes abierto para marcar disponibilidad. Te avisaremos cuando se abra el siguiente.</p>
      </section>
    );
  }

  // Antes de mostrar sus días, que confirme que es él: últimos 4 dígitos de su celular.
  const verificado = firmaValida((await cookies()).get(nombreCookie(token))?.value, token, persona.celular, secretoVerificacion());
  if (!verificado) {
    return (
      <section className="angosto">
        <h1>Hola, {saludo}</h1>
        <p>Para cuidar tu información, confirma que eres tú.</p>
        <form action={verificarLector} className="formulario verificar-lector">
          <input type="hidden" name="token" value={token} />
          <label>
            Escribe los <strong>últimos 4 números</strong> de tu celular
            <input name="digitos" inputMode="numeric" pattern="[0-9 ]*" maxLength={5} autoComplete="off" required
              placeholder="0000" aria-invalid={error === "digitos" || undefined} />
          </label>
          {error === "digitos" && (
            <p role="alert" className="aviso-error">Esos números no coinciden. Revisa e intenta otra vez.</p>
          )}
          <button type="submit" className="grande">Continuar</button>
        </form>
        <p><small>Si este enlace no es tuyo, por favor no lo uses. Si cambiaste de celular, avísale a la coordinación.</small></p>
      </section>
    );
  }

  const [anio, mes] = periodo.mes.split("-").map(Number);
  const { desde, hasta } = rangoDelMes(anio, mes);
  const { data: misasData } = await db.from("misa")
    .select("id, horario_id, inicia_en, lugar, lectores_requeridos, cancelada, grupo, celebracion:celebracion_id ( fecha, nombre, tipo )")
    .gte("inicia_en", desde.toISOString()).lt("inicia_en", hasta.toISOString())
    .eq("cancelada", false).order("inicia_en");
  // Al lector de misa fija solo se le preguntan los días entre semana.
  const misas = ((misasData ?? []) as unknown as (MisaDelMes & MisaAsignable)[]).filter((m) => pideDisponibilidad(persona, m));
  const soloEntreSemana = persona.tipo === "lector_misa_fija";
  const { data: previas } = misas.length
    ? await db.from("disponibilidad").select("misa_id, puede").eq("persona_id", persona.id).in("misa_id", misas.map((m) => m.id))
    : { data: [] as { misa_id: string; puede: boolean }[] };
  const marcadas = new Set((previas ?? []).filter((d) => d.puede).map((d) => d.misa_id));
  const { data: respuesta } = await db.from("respuesta_disponibilidad").select("comentario")
    .eq("periodo_id", periodo.id).eq("persona_id", persona.id).maybeSingle();

  const titulo = nombreMes(anio, mes);
  const limite = new Date(periodo.cierra_en).toLocaleDateString("es-MX", {
    timeZone: "America/Ciudad_Juarez", weekday: "long", day: "numeric", month: "long",
  });

  return (
    <section className="angosto">
      <h1>Hola, {saludo}</h1>
      {guardado !== undefined && (
        <p role="status" className="aviso-ok">
          ¡Gracias! Guardamos tu disponibilidad ({guardado} {guardado === "1" ? "día" : "días"}). Puedes cambiarla
          con este mismo enlace hasta la fecha límite.
        </p>
      )}
      <p>
        Marca los días de <strong>{titulo}</strong> en los que <strong>sí puedes</strong> proclamar la Palabra{soloEntreSemana ? " entre semana (tu misa de siempre ya está apartada para ti)" : ""}. La coordinación te asignará la misa y el horario.
        Tienes hasta el <strong>{limite}</strong>.
      </p>

      <form action={guardarDisponibilidad}>
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="periodo" value={periodo.id} />
        <fieldset className="sin-borde">
          <legend><strong>Días en que puedo</strong></legend>
          {agruparPorDia(misas).map(([fecha, delDia]) => {
            const especial = delDia.map((m) => m.celebracion?.nombre).find((n) => n && n !== nombreDia(fecha));
            return (
              <label key={fecha} className="opcion-misa">
                <input type="checkbox" name="dia" value={fecha} defaultChecked={delDia.some((m) => marcadas.has(m.id))} />
                <span>{nombreDia(fecha)}{especial ? <small> · {especial}</small> : null}</span>
              </label>
            );
          })}
        </fieldset>
        {misas.length === 0 && <p>Todavía no hay días cargados para este mes.</p>}

        <label className="formulario" style={{ marginTop: "1rem" }}>
          Comentario (opcional)
          <textarea name="comentario" rows={2} maxLength={300} defaultValue={respuesta?.comentario ?? ""}
            placeholder="Por ejemplo: estaré fuera la última semana" />
        </label>
        <p><small>Si no puedes ningún día, deja todo sin marcar y presiona Guardar para que sepamos que ya respondiste.</small></p>
        <button type="submit" style={{ width: "100%", padding: ".8rem", fontSize: "1.1rem" }}>Guardar mi disponibilidad</button>
      </form>
    </section>
  );
}
