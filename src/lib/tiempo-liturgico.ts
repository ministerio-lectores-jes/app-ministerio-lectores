/**
 * Tiempo litúrgico y color de una fecha, según el calendario romano como se
 * celebra en México (Epifanía en el domingo entre el 2 y el 8 de enero).
 */

export type ColorLiturgico = "morado" | "rosa" | "blanco" | "verde" | "rojo";

export interface TiempoLiturgico {
  tiempo: "adviento" | "navidad" | "ordinario" | "cuaresma" | "pascua";
  /** Nombre que se muestra, p. ej. "Tiempo de Adviento" o "Domingo de Ramos". */
  nombre: string;
  color: ColorLiturgico;
}

/**
 * Tono para la barra y los botones. En días blancos la barra se pinta blanca (ver
 * clase .dia-blanco) y este tono queda como gris oscuro para letras, iconos y botones.
 * Todos tienen contraste ≥ 4.5:1 con blanco.
 */
export const TONOS: Record<ColorLiturgico, string> = {
  morado: "#5b2a86",
  rosa: "#a8326e",
  blanco: "#3f3f46", // en días blancos la barra es blanca; este gris es para letras, iconos y botones
  verde: "#2e6b34",
  rojo: "#a61b1b",
};

const DIA = 86_400_000;
const fecha = (a: number, m: number, d: number) => Date.UTC(a, m - 1, d);
const diaSemana = (t: number) => new Date(t).getUTCDay(); // 0 = domingo

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher, calendario gregoriano). */
export function domingoDePascua(anio: number): number {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fecha(anio, mes, dia);
}

/** Primer domingo de Adviento: cuarto domingo antes de Navidad. */
export function primerDomingoDeAdviento(anio: number): number {
  const navidad = fecha(anio, 12, 25);
  const w = diaSemana(navidad);
  const cuartoDomingo = navidad - (w === 0 ? 7 : w) * DIA;
  return cuartoDomingo - 21 * DIA;
}

/** Bautismo del Señor, último día del tiempo de Navidad. */
export function bautismoDelSenor(anio: number): number {
  const enero2 = fecha(anio, 1, 2);
  const epifania = enero2 + ((7 - diaSemana(enero2)) % 7) * DIA; // domingo entre 2 y 8 de enero
  const diaEpifania = new Date(epifania).getUTCDate();
  return epifania + (diaEpifania >= 7 ? 1 : 7) * DIA;
}

export function tiempoLiturgico(anio: number, mes: number, dia: number): TiempoLiturgico {
  const hoy = fecha(anio, mes, dia);
  const adviento = primerDomingoDeAdviento(anio);
  const pascua = domingoDePascua(anio);
  const t = (tiempo: TiempoLiturgico["tiempo"], nombre: string, color: ColorLiturgico) => ({ tiempo, nombre, color });

  if (hoy >= fecha(anio, 12, 25) || hoy <= bautismoDelSenor(anio)) return t("navidad", "Tiempo de Navidad", "blanco");
  if (hoy >= adviento) {
    if (hoy === adviento + 14 * DIA) return t("adviento", "Domingo Gaudete", "rosa");
    return t("adviento", "Tiempo de Adviento", "morado");
  }
  if (hoy < pascua - 46 * DIA) return t("ordinario", "Tiempo Ordinario", "verde");
  if (hoy < pascua) {
    if (hoy === pascua - 21 * DIA) return t("cuaresma", "Domingo Laetare", "rosa");
    if (hoy === pascua - 7 * DIA) return t("cuaresma", "Domingo de Ramos", "rojo");
    if (hoy === pascua - 2 * DIA) return t("cuaresma", "Viernes Santo", "rojo");
    if (hoy >= pascua - 3 * DIA) return t("cuaresma", "Triduo Pascual", "blanco");
    return t("cuaresma", "Tiempo de Cuaresma", "morado");
  }
  if (hoy === pascua + 49 * DIA) return t("pascua", "Pentecostés", "rojo");
  if (hoy < pascua + 49 * DIA) return t("pascua", "Tiempo de Pascua", "blanco");
  return t("ordinario", "Tiempo Ordinario", "verde");
}
