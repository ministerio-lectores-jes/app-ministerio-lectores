import { cache } from "react";
import { supabaseServidor } from "@/lib/supabase";
import { partesLocales } from "@/lib/zona-horaria";
import { TONOS, tiempoLiturgico, type ColorLiturgico, type TiempoLiturgico } from "@/lib/tiempo-liturgico";

export interface Hoy {
  fecha: string;
  tiempo: TiempoLiturgico;
  /** Color que manda: el del misal si ya está cargado; si no, el calculado del tiempo litúrgico. */
  color: ColorLiturgico;
  tono: string;
  /** Color de la barra del navegador en el celular. */
  tonoNavegador: string;
  nombreDia: string | null;
  santoral: string | null;
}

const COLORES: ColorLiturgico[] = ["morado", "rosa", "blanco", "verde", "rojo"];

/** Datos litúrgicos de hoy (una sola consulta por petición). */
export const hoyLiturgico = cache(async (): Promise<Hoy> => {
  const { anio, mes, dia } = partesLocales(new Date());
  const fecha = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  const tiempo = tiempoLiturgico(anio, mes, dia);
  let delMisal: { nombre: string; color: string; santoral: string | null } | null = null;
  try {
    const { data } = await supabaseServidor().from("dia_liturgico").select("nombre, color, santoral").eq("fecha", fecha).maybeSingle();
    delMisal = data;
  } catch {
    // Sin conexión o sin variables: se usa el color calculado.
  }
  const color = COLORES.includes(delMisal?.color as ColorLiturgico) ? (delMisal!.color as ColorLiturgico) : tiempo.color;
  return { fecha, tiempo, color, tono: TONOS[color], tonoNavegador: color === "blanco" ? "#ffffff" : TONOS[color], nombreDia: delMisal?.nombre ?? null, santoral: delMisal?.santoral ?? null };
});
