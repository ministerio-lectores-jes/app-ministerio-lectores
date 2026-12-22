import { describe, expect, it } from "vitest";
import { opcionesDeCita } from "@/lib/lecturas";
import {
  elegirVigilia, lecturaDePuesto, lecturasDeMisa, planearLecturas, textoLectura, type Juego, type LecturaMisa, type PuestoActual,
} from "@/lib/lecturas-misa";

const l = (fecha: string, orden: number, tipo: LecturaMisa["tipo"], cita: string, extra: Partial<LecturaMisa> = {}): LecturaMisa =>
  ({ fecha, misa: "", orden, tipo, cita, titulo: null, omitible: false, ...extra });

const SABADO = "2027-03-27";
const DOMINGO = "2027-03-28";
const ordinales = ["Primera", "Segunda", "Tercera", "Cuarta", "Quinta", "Sexta", "Séptima"];
const vigilia: LecturaMisa[] = [
  ...ordinales.flatMap((n, i) => [
    l(SABADO, i * 2 + 1, "lectura", i === 2 ? "Éxodo 14, 15—15, 1" : `Lectura AT ${i + 1}`, { misa: "Vigilia Pascual", titulo: `${n} lectura`, omitible: i !== 2 }),
    l(SABADO, i * 2 + 2, "salmo", i === 6 ? "Salmo 41 y 42 o bien Isaías 12 o bien Salmo 50" : `Salmo ${i + 1}`, { misa: "Vigilia Pascual", omitible: i !== 2 }),
  ]),
  l(SABADO, 15, "epistola", "Romanos 6, 3-11", { misa: "Vigilia Pascual", titulo: "Epístola" }),
  l(SABADO, 16, "salmo", "Salmo 117", { misa: "Vigilia Pascual" }),
  l(SABADO, 17, "evangelio", "Marcos 16, 1-7", { misa: "Vigilia Pascual" }),
];
const pascua: LecturaMisa[] = [
  l(DOMINGO, 1, "primera", "Hechos 10, 34. 37-43"),
  l(DOMINGO, 2, "salmo", "Salmo 117"),
  l(DOMINGO, 3, "segunda", "Colosenses 3, 1-4 o bien 1 Corintios 5, 6-8"),
  l(DOMINGO, 4, "secuencia", "Secuencia de Pascua"),
  l(DOMINGO, 5, "evangelio", "Juan 20, 1-9"),
];
const todas = [...vigilia, ...pascua];
const misa = (inicia_en: string, extra = {}) => ({ inicia_en, ...extra });
const juegoVigilia: Juego = { fecha: SABADO, misa: "Vigilia Pascual", lecturas: vigilia };
const juegoPascua: Juego = { fecha: DOMINGO, misa: "", lecturas: pascua };

describe("opcionesDeCita", () => {
  it("separa todas las opciones", () => {
    expect(opcionesDeCita("Salmo 41 y 42 o bien Isaías 12 o bien Salmo 50")).toEqual(["Salmo 41 y 42", "Isaías 12", "Salmo 50"]);
    expect(opcionesDeCita("Génesis 1, 1—2, 2 o bien (forma breve) Génesis 1, 1. 26-31")).toHaveLength(2);
    expect(opcionesDeCita("Isaías 42, 1-4")).toEqual(["Isaías 42, 1-4"]);
  });
});

describe("lecturasDeMisa", () => {
  it("el Sábado Santo por la noche usa la Vigilia y el domingo las de Pascua", () => {
    expect(lecturasDeMisa(misa("2027-03-28T02:00:00Z"), todas).juego?.misa).toBe("Vigilia Pascual"); // sábado 8 p. m.
    expect(lecturasDeMisa(misa("2027-03-28T15:00:00Z"), todas).juego).toEqual(juegoPascua);
  });
  it("el sábado por la tarde usa las del domingo; por la mañana, las del sábado", () => {
    const x = [l("2027-01-16", 1, "primera", "Sábado"), l("2027-01-17", 1, "primera", "Domingo"), l("2027-01-17", 3, "segunda", "Dos")];
    expect(lecturasDeMisa(misa("2027-01-17T01:00:00Z"), x).juego?.lecturas[0].cita).toBe("Domingo"); // 6 p. m.
    expect(lecturasDeMisa(misa("2027-01-16T15:00:00Z"), x).juego?.lecturas[0].cita).toBe("Sábado"); // 8 a. m.
  });
  it("en Nochebuena no adivina, y respeta lo que se elija", () => {
    const x = [l("2027-12-24", 1, "primera", "Feria"), ...["Misa de la vigilia", "Misa de la noche", "Misa del día"].map((m) => l("2027-12-25", 1, "primera", m, { misa: m }))];
    const noche = lecturasDeMisa(misa("2027-12-25T03:00:00Z"), x);
    expect(noche).toMatchObject({ juego: null, elegir: true });
    expect(noche.opciones).toHaveLength(4);
    expect(lecturasDeMisa(misa("2027-12-25T03:00:00Z", { lecturas_fecha: "2027-12-25", lecturas_misa: "Misa de la noche" }), x).juego?.misa).toBe("Misa de la noche");
    expect(lecturasDeMisa(misa("2027-12-25T18:00:00Z"), x).juego?.misa).toBe("Misa del día");
  });
  it("pregunta en la víspera de una solemnidad, pero no antes de Ceniza", () => {
    const x = (v: string, d: string) => [l(v, 1, "primera", "Feria"), l(d, 1, "primera", "A"), l(d, 3, "segunda", "B")];
    expect(lecturasDeMisa(misa("2027-01-01T01:00:00Z"), x("2026-12-31", "2027-01-01")).elegir).toBe(true);
    expect(lecturasDeMisa(misa("2027-02-10T01:00:00Z"), x("2027-02-09", "2027-02-10")).juego?.lecturas[0].cita).toBe("Feria");
  });
  it("sin lecturas cargadas no falla", () => {
    expect(lecturasDeMisa(misa("2027-03-28T15:00:00Z"), [])).toEqual({ juego: null, opciones: [], elegir: false });
  });
});

describe("texto del recordatorio", () => {
  it("con una sola cita solo la dice", () => {
    expect(textoLectura({ nombre: "Primera lectura" }, juegoPascua)).toBe("Cita: Hechos 10, 34. 37-43.");
  });
  it("con «o bien» sugiere preguntar al sacristán o al sacerdote", () => {
    expect(textoLectura({ nombre: "Segunda lectura" }, juegoPascua)).toBe(
      "Hay 2 opciones: Colosenses 3, 1-4 o bien 1 Corintios 5, 6-8. Practica todas las opciones y, antes de la misa, pregunta al sacristán o al sacerdote cuál se eligió.");
  });
  it("en la Vigilia incluye el salmo, y también avisa si el salmo tiene opciones", () => {
    expect(textoLectura({ nombre: "Tercera lectura", lectura_orden: 5 }, juegoVigilia)).toBe("Cita: Éxodo 14, 15—15, 1. Le sigue el salmo: Salmo 3.");
    expect(textoLectura({ nombre: "Séptima lectura", lectura_orden: 13 }, juegoVigilia)).toContain("pregunta al sacristán o al sacerdote");
  });
  it("sin lectura conocida no agrega nada", () => {
    expect(textoLectura({ nombre: "Lectura 4" }, juegoPascua)).toBe("");
    expect(textoLectura({ nombre: "Primera lectura" }, null)).toBe("");
  });
  it("no confunde un puesto «Salmo» en la Vigilia, donde hay varios", () => {
    expect(lecturaDePuesto({ nombre: "Salmo responsorial" }, juegoVigilia)).toBeNull();
  });
});

describe("elegirVigilia", () => {
  it("nunca quita el Éxodo ni la epístola y exige al menos dos del Antiguo Testamento", () => {
    expect(elegirVigilia(juegoVigilia, new Set([1, 13]))?.map((x) => x.orden)).toEqual([1, 5, 13, 15]);
    expect(elegirVigilia(juegoVigilia, new Set())).toBeNull();
  });
});

describe("planearLecturas", () => {
  const p = (id: string, orden: number, nombre: string, lectura_orden: number | null, persona_id: string | null, estado = "confirmada"): PuestoActual =>
    ({ id, orden, nombre, lectura_orden, persona_id, estado: persona_id ? estado : null });
  const n = (nombre: string, lectura_orden: number) => ({ nombre, lectura_orden });

  it("al quitar una lectura de en medio, los demás conservan la suya", () => {
    const r = planearLecturas([p("a", 1, "Primera lectura", 1, "mary"), p("b", 2, "Segunda lectura", 3, "chava"), p("c", 3, "Tercera lectura", 5, "rosy")],
      [n("Primera lectura", 1), n("Tercera lectura", 5)]);
    expect(r.filas.map((f) => [f.id, f.orden])).toEqual([["a", 1], ["c", 2]]);
    expect(r.quitados.map((x) => x.persona_id)).toEqual(["chava"]);
  });
  it("la primera vez acomoda a los ya asignados sin avisarles de más", () => {
    const r = planearLecturas([p("a", 1, "Primera lectura", null, "mary"), p("b", 2, "Salmo responsorial", null, "chava")],
      [n("Primera lectura", 1), n("Tercera lectura", 5)]);
    expect(r.filas.map((f) => f.id)).toEqual(["a", "b"]);
    expect(r.quitados).toEqual([]);
  });
  it("no avisa a quien ya había dicho que no podrá", () => {
    const r = planearLecturas([p("a", 1, "Primera lectura", 1, "mary"), p("b", 2, "Cuarta lectura", 7, "chava", "cancelada")], [n("Primera lectura", 1)]);
    expect(r.quitados).toEqual([]);
  });
});
