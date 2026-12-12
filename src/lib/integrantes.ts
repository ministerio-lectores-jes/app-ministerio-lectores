/** Tipos de integrante, en el orden en que aparecen en el formulario. */
export const TIPOS_INTEGRANTE = [
  { valor: "lector_integrante", nombre: "Lector integrante", opcional: false },
  { valor: "lector_apoyo", nombre: "Lector de apoyo", opcional: false },
  { valor: "lector_misa_fija", nombre: "Lector de misa fija", opcional: true },
  { valor: "parroco", nombre: "Párroco", opcional: false },
  { valor: "vicario", nombre: "Vicario", opcional: true },
  { valor: "diacono", nombre: "Diácono", opcional: true },
  { valor: "coordinador_general", nombre: "Coordinador general de ministerios", opcional: true },
] as const;

export type TipoIntegrante = (typeof TIPOS_INTEGRANTE)[number]["valor"];

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export interface Integrante {
  id: string;
  nombre: string;
  apodo: string;
  celular: string;
  tipo: TipoIntegrante;
  cumple_dia: number;
  cumple_mes: number;
  cumple_anio: number | null;
  activo: boolean;
  acepta_mensajes: boolean;
  /** Solo para "Lector de misa fija": el horario en el que siempre lee. */
  misa_fija_horario_id: string | null;
  /** Lector de misa fija que además lee entre semana (se le pide disponibilidad de esos días). */
  lee_entre_semana: boolean;
  /** Recibe los avisos generales del tablero. */
  recibe_avisos: boolean;
}

export type DatosIntegrante = Omit<Integrante, "id">;

export function nombreTipo(tipo: string): string {
  return TIPOS_INTEGRANTE.find((t) => t.valor === tipo)?.nombre ?? tipo;
}

/**
 * Convierte lo que se escriba en el campo de celular al formato que usa WhatsApp
 * (E.164): "656 123 4567" → "+526561234567". Acepta también números con lada de
 * país ("+1 915 …" para El Paso). Devuelve null si no parece un celular válido.
 */
export function normalizarCelular(entrada: string): string | null {
  const texto = entrada.trim();
  const conMas = texto.startsWith("+") || texto.startsWith("00");
  let digitos = texto.replace(/\D/g, "");
  if (texto.startsWith("00")) digitos = digitos.slice(2);

  if (!conMas && digitos.length === 10) return `+52${digitos}`;
  // Formato antiguo de celulares de México: 52 1 + 10 dígitos.
  if (digitos.length === 13 && digitos.startsWith("521")) return `+52${digitos.slice(3)}`;
  if (digitos.length === 12 && digitos.startsWith("52")) return `+${digitos}`;
  if (conMas && digitos.length >= 8 && digitos.length <= 15) return `+${digitos}`;
  return null;
}

/** Muestra +526561234567 como "656 123 4567"; otros países se dejan como están. */
export function mostrarCelular(e164: string): string {
  const m = /^\+52(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : e164;
}

function diasDelMes(mes: number, anio: number | null): number {
  if (mes === 2) {
    if (anio === null) return 29;
    const bisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
    return bisiesto ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

/** Compara apodos sin importar mayúsculas, acentos ni espacios: "Mary" = "mary " = "Marý". */
export function mismoApodo(a: string, b: string): boolean {
  const limpio = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  return limpio(a) === limpio(b);
}

/** Cómo saludar a la persona: su apodo si lo tiene, si no su primer nombre. */
export function nombreParaSaludo(p: { nombre: string; apodo?: string | null }): string {
  return p.apodo?.trim() || p.nombre.trim().split(" ")[0];
}

export function mostrarCumple(dia: number, mes: number, anio: number | null): string {
  return `${dia} de ${MESES[mes - 1]}${anio ? ` de ${anio}` : ""}`;
}

export type ResultadoValidacion =
  | { ok: true; datos: DatosIntegrante }
  | { ok: false; errores: Partial<Record<keyof DatosIntegrante, string>> };

/** Valida los campos del formulario de alta/edición de integrante. */
export function validarIntegrante(form: FormData, anioActual = new Date().getFullYear()): ResultadoValidacion {
  const texto = (campo: string) => form.get(campo)?.toString().trim() ?? "";
  const errores: Partial<Record<keyof DatosIntegrante, string>> = {};

  const nombre = texto("nombre").replace(/\s+/g, " ");
  if (nombre.length < 3) errores.nombre = "Escribe el nombre completo.";

  const apodo = texto("apodo").replace(/\s+/g, " ");
  if (!apodo) errores.apodo = "Escribe cómo le dicen, por ejemplo Mary.";
  else if (apodo.length > 40) errores.apodo = "Máximo 40 letras.";

  const celular = normalizarCelular(texto("celular"));
  if (!celular) errores.celular = "Escribe los 10 dígitos del celular, por ejemplo 656 123 4567.";

  const tipo = texto("tipo");
  if (!TIPOS_INTEGRANTE.some((t) => t.valor === tipo)) errores.tipo = "Elige el tipo de integrante.";

  const mes = Number(texto("cumple_mes"));
  const dia = Number(texto("cumple_dia"));
  const anioTexto = texto("cumple_anio");
  const anio = anioTexto ? Number(anioTexto) : null;

  if (anio !== null && (!Number.isInteger(anio) || anio < 1900 || anio > anioActual)) {
    errores.cumple_anio = "El año no es válido. Puedes dejarlo vacío.";
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    errores.cumple_mes = "Elige el mes del cumpleaños.";
  } else if (!Number.isInteger(dia) || dia < 1 || dia > diasDelMes(mes, errores.cumple_anio ? null : anio)) {
    errores.cumple_dia = "El día no existe en ese mes.";
  }

  const misaFija = tipo === "lector_misa_fija";
  const horario = texto("misa_fija_horario_id");
  if (misaFija && !/^[0-9a-f-]{36}$/i.test(horario)) {
    errores.misa_fija_horario_id = "Elige la misa en la que siempre lee.";
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };

  return {
    ok: true,
    datos: {
      nombre,
      apodo,
      celular: celular!,
      tipo: tipo as TipoIntegrante,
      cumple_dia: dia,
      cumple_mes: mes,
      cumple_anio: anio,
      activo: form.get("activo") === "on",
      acepta_mensajes: form.get("acepta_mensajes") === "on",
      misa_fija_horario_id: misaFija ? horario : null,
      lee_entre_semana: misaFija && form.get("lee_entre_semana") === "on",
      recibe_avisos: form.get("recibe_avisos") === "on",
    },
  };
}
