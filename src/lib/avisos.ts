import { TIPOS_INTEGRANTE, type TipoIntegrante } from "./integrantes";
import { enSilencio, REGLAS_POR_DEFECTO, type ReglasRecordatorio } from "./recordatorios";
import { ZONA_PARROQUIA, localAUtc, partesLocales } from "./zona-horaria";

export const MAX_TITULO = 60;
export const MAX_TEXTO = 700;

/** Tipos que se marcan solos al escribir un aviso nuevo. */
export const TIPOS_POR_DEFECTO: TipoIntegrante[] = ["lector_integrante", "lector_apoyo"];

/** Nombre de la plantilla que hay que aprobar en Meta. */
export const PLANTILLA_AVISO = "aviso_ministerio";

export interface Aviso {
  id: string;
  titulo: string;
  texto: string;
  tipos: TipoIntegrante[];
  programado_para: string;
  enviado_en: string | null;
  cancelado: boolean;
  creado_por: string | null;
  creado_en: string;
}

export type DatosAviso = Pick<Aviso, "titulo" | "texto" | "tipos" | "programado_para">;

export type ResultadoAviso =
  | { ok: true; datos: DatosAviso }
  | { ok: false; errores: Partial<Record<"titulo" | "texto" | "tipos" | "programado_para", string>> };

/** "2026-12-12T18:30" (hora de Juárez) → instante UTC. Null si no es válida. */
export function leerFechaLocal(valor: string, zona: string = ZONA_PARROQUIA): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(valor.trim());
  if (!m) return null;
  const [anio, mes, dia, hora, minuto] = m.slice(1).map(Number);
  const fecha = localAUtc({ anio, mes, dia, hora, minuto }, zona);
  const p = partesLocales(fecha, zona);
  // Descarta fechas imposibles como 31 de febrero.
  if (p.anio !== anio || p.mes !== mes || p.dia !== dia) return null;
  return fecha;
}

/** Instante UTC → "2026-12-12T18:30" para el campo de fecha y hora del formulario. */
export function aFechaLocal(fecha: Date, zona: string = ZONA_PARROQUIA): string {
  const p = partesLocales(fecha, zona);
  const d = (n: number) => String(n).padStart(2, "0");
  return `${p.anio}-${d(p.mes)}-${d(p.dia)}T${d(p.hora)}:${d(p.minuto)}`;
}

/** Valida el formulario de aviso. */
export function validarAviso(form: FormData, ahora: Date = new Date(), zona: string = ZONA_PARROQUIA): ResultadoAviso {
  const texto = (campo: string) => form.get(campo)?.toString() ?? "";
  const errores: Extract<ResultadoAviso, { ok: false }>["errores"] = {};

  const titulo = texto("titulo").trim().replace(/\s+/g, " ");
  if (!titulo) errores.titulo = "Escribe un título corto.";
  else if (titulo.length > MAX_TITULO) errores.titulo = `Máximo ${MAX_TITULO} letras.`;

  const cuerpo = texto("texto").replace(/\r\n/g, "\n").trim();
  if (!cuerpo) errores.texto = "Escribe el aviso.";
  else if (cuerpo.length > MAX_TEXTO) errores.texto = `Máximo ${MAX_TEXTO} letras (llevas ${cuerpo.length}).`;

  const validos = new Set<string>(TIPOS_INTEGRANTE.map((t) => t.valor));
  const tipos = form.getAll("tipos").map(String).filter((t) => validos.has(t)) as TipoIntegrante[];
  if (tipos.length === 0) errores.tipos = "Elige al menos a quién va dirigido.";

  let programado = ahora;
  if (texto("cuando") === "programar") {
    const fecha = leerFechaLocal(texto("programado_para"), zona);
    if (!fecha) errores.programado_para = "Elige el día y la hora.";
    else if (fecha.getTime() < ahora.getTime() - 60_000) errores.programado_para = "Esa hora ya pasó.";
    else programado = fecha;
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return {
    ok: true,
    datos: { titulo, texto: cuerpo, tipos: [...new Set(tipos)], programado_para: programado.toISOString() },
  };
}

/**
 * Meta no acepta saltos de línea, tabuladores ni más de 4 espacios seguidos dentro
 * de una variable de plantilla. Los renglones se unen con " · ".
 */
export function textoParaPlantilla(texto: string): string {
  return texto
    .split(/\n+/)
    .map((r) => r.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ");
}

/** Cómo se verá el mensaje en WhatsApp (para la vista previa). */
export function vistaPrevia(saludo: string, titulo: string, texto: string): string {
  return `Hola ${saludo}, te compartimos un aviso del Ministerio de Lectores de la parroquia:\n\n*${titulo || "Título"}*\n${textoParaPlantilla(texto) || "Texto del aviso"}\n\nSi tienes dudas, comunícate con la coordinación. Dios te bendiga.`;
}

/** ¿Este instante cae en el horario de silencio (10 p. m. a 7 a. m.)? */
export function avisoEnSilencio(fecha: Date, reglas: ReglasRecordatorio = REGLAS_POR_DEFECTO, zona: string = ZONA_PARROQUIA): boolean {
  return enSilencio(partesLocales(fecha, zona).hora, reglas);
}

export type EstadoAviso = "cancelado" | "enviado" | "enviando" | "programado";

export function estadoAviso(a: Pick<Aviso, "cancelado" | "enviado_en" | "programado_para">, ahora: Date = new Date()): EstadoAviso {
  if (a.cancelado) return "cancelado";
  if (a.enviado_en) return "enviado";
  return new Date(a.programado_para) <= ahora ? "enviando" : "programado";
}

export const NOMBRE_ESTADO: Record<EstadoAviso, string> = {
  cancelado: "Cancelado",
  enviado: "Enviado",
  enviando: "Enviándose",
  programado: "Programado",
};
