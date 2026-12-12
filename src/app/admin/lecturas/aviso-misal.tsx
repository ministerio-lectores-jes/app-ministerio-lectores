import { supabaseServidor } from "@/lib/supabase";
import { aFechaLocal } from "@/lib/avisos";
import { MESES } from "@/lib/integrantes";
import { misalPorPedir } from "@/lib/lecturas";

/** Recuadro que, desde el día 20, recuerda subir el misal del mes siguiente si aún no está cargado. */
export async function AvisoMisal() {
  const pedir = misalPorPedir(aFechaLocal(new Date()).slice(0, 10));
  if (!pedir) return null;

  const db = supabaseServidor();
  const { count, error } = await db.from("dia_liturgico").select("fecha", { count: "exact", head: true })
    .gte("fecha", pedir.desde).lt("fecha", pedir.hasta);
  if (error || (count ?? 0) > 0) return null;

  const nombre = `${MESES[pedir.mes - 1]} ${pedir.anio}`;
  return (
    <div className="aviso-misal" role="note">
      <p><strong>📖 Falta el misal de {nombre}.</strong></p>
      <p>
        Cuando te llegue el PDF, súbelo al chat de Claude para cargar las lecturas.
        Este recuadro se quita solo en cuanto las lecturas de {MESES[pedir.mes - 1]} estén cargadas.
      </p>
    </div>
  );
}
