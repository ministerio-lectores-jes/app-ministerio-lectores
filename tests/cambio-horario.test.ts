import { describe, expect, it } from "vitest";
import { cambiosDelAnio, proximoCambio, textoAvisoCambio } from "@/lib/cambio-horario";

describe("cambio de horario en Ciudad Juárez", () => {
  it("encuentra las dos fechas de 2027 (como EE. UU.)", () => {
    const c = cambiosDelAnio(2027, "America/Ciudad_Juarez");
    expect(c.map((x) => [x.fecha, x.tipo, x.de, x.a])).toEqual([
      ["2027-03-14", "verano", "18:00", "19:00"],
      ["2027-11-07", "invierno", "19:00", "18:00"],
    ]);
  });

  it("solo avisa dentro de los 30 días previos", () => {
    expect(proximoCambio("2026-12-12", 30, "America/Ciudad_Juarez")).toBeNull();
    expect(proximoCambio("2027-02-20", 30, "America/Ciudad_Juarez")?.fecha).toBe("2027-03-14");
    expect(proximoCambio("2027-03-14", 30, "America/Ciudad_Juarez")?.tipo).toBe("verano");
    expect(proximoCambio("2027-03-15", 30, "America/Ciudad_Juarez")).toBeNull();
  });

  it("propone el texto del aviso", () => {
    const [verano] = cambiosDelAnio(2027, "America/Ciudad_Juarez");
    expect(textoAvisoCambio(verano).texto).toContain("6:00 p. m. (entre semana, sábado y domingo) pasan a las 7:00 p. m.");
    expect(textoAvisoCambio(verano).texto).toContain("del domingo 14 de marzo");
  });
});
