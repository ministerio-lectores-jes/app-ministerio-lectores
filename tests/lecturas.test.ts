import { describe, expect, it } from "vitest";
import { agruparPorMisa, resumenCitas } from "@/lib/lecturas";

const l = (misa: string, orden: number, cita: string) => ({ misa, orden, cita });

describe("lecturas del día", () => {
  it("resume las citas en orden", () => {
    expect(resumenCitas([l("", 3, "Lucas 10, 21-24"), l("", 1, "Isaías 11, 1-10"), l("", 2, "Salmo 71")]))
      .toBe("Isaías 11, 1-10 · Salmo 71 · Lucas 10, 21-24");
  });

  it("ordena las misas de Navidad y resume la misa del día", () => {
    const navidad = [l("Misa del día", 1, "Isaías 52, 7-10"), l("Misa de la noche", 1, "Isaías 9, 1-3. 5-6"), l("Misa de la vigilia", 1, "Isaías 62, 1-5")];
    expect(agruparPorMisa(navidad).map(([m]) => m)).toEqual(["Misa de la vigilia", "Misa de la noche", "Misa del día"]);
    expect(resumenCitas(navidad)).toBe("Isaías 52, 7-10");
  });
});
