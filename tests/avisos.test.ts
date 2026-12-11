import { describe, expect, it } from "vitest";
import {
  aFechaLocal, avisoEnSilencio, estadoAviso, leerFechaLocal, textoParaPlantilla, validarAviso, vistaPrevia,
} from "@/lib/avisos";

const Z = "America/Ciudad_Juarez";
const ahora = leerFechaLocal("2026-12-11T13:00", Z)!;

function formulario(campos: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) f.append(k, x);
  return f;
}

describe("fechas en hora de Juárez", () => {
  it("ida y vuelta", () => {
    expect(aFechaLocal(leerFechaLocal("2026-12-24T18:30", Z)!, Z)).toBe("2026-12-24T18:30");
    // Diciembre: UTC-7
    expect(leerFechaLocal("2026-12-24T18:30", Z)!.toISOString()).toBe("2026-12-25T01:30:00.000Z");
  });
  it("rechaza fechas imposibles", () => {
    expect(leerFechaLocal("2026-02-31T10:00", Z)).toBeNull();
    expect(leerFechaLocal("mañana", Z)).toBeNull();
  });
});

describe("validarAviso", () => {
  it("acepta un aviso inmediato", () => {
    const r = validarAviso(formulario({ titulo: " Ensayo ", texto: "Hola\r\na todos", tipos: ["lector_integrante", "parroco"], cuando: "ahora" }), ahora, Z);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.datos.titulo).toBe("Ensayo");
      expect(r.datos.texto).toBe("Hola\na todos");
      expect(r.datos.programado_para).toBe(ahora.toISOString());
    }
  });
  it("programa en hora local", () => {
    const r = validarAviso(formulario({ titulo: "X", texto: "Y", tipos: "lector_apoyo", cuando: "programar", programado_para: "2026-12-20T09:00" }), ahora, Z);
    expect(r.ok && r.datos.programado_para).toBe("2026-12-20T16:00:00.000Z");
  });
  it("marca errores", () => {
    const r = validarAviso(formulario({ titulo: "", texto: "a".repeat(701), tipos: "otro", cuando: "programar", programado_para: "2026-12-10T09:00" }), ahora, Z);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["programado_para", "texto", "tipos", "titulo"]);
  });
});

describe("texto para WhatsApp", () => {
  it("quita saltos de línea y espacios de más", () => {
    expect(textoParaPlantilla("Ensayo el sábado\n\n   a las   5 pm\n")).toBe("Ensayo el sábado · a las 5 pm");
  });
  it("vista previa", () => {
    expect(vistaPrevia("Mary", "Ensayo", "Sábado\n5 pm")).toContain("*Ensayo*\nSábado · 5 pm");
  });
});

describe("silencio y estado", () => {
  it("10 p. m. a 7 a. m. es silencio", () => {
    expect(avisoEnSilencio(leerFechaLocal("2026-12-11T22:30", Z)!, undefined, Z)).toBe(true);
    expect(avisoEnSilencio(leerFechaLocal("2026-12-11T07:00", Z)!, undefined, Z)).toBe(false);
  });
  it("estados", () => {
    const base = { cancelado: false, enviado_en: null, programado_para: "2026-12-20T16:00:00Z" };
    expect(estadoAviso(base, ahora)).toBe("programado");
    expect(estadoAviso({ ...base, programado_para: "2026-12-01T00:00:00Z" }, ahora)).toBe("enviando");
    expect(estadoAviso({ ...base, enviado_en: "x" }, ahora)).toBe("enviado");
    expect(estadoAviso({ ...base, cancelado: true }, ahora)).toBe("cancelado");
  });
});
