import { describe, expect, it } from "vitest";
import { generarMisasDelMes, type HorarioMisa } from "@/lib/horarios";

const base: Omit<HorarioMisa, "id" | "hora"> = {
  dia_semana: 0,
  lugar: "Templo",
  lectores_requeridos: 3,
  vigente_desde: "2026-01-01",
  vigente_hasta: null,
  activo: true,
};

describe("generarMisasDelMes", () => {
  it("genera cada domingo de diciembre 2026 para cada horario", () => {
    const misas = generarMisasDelMes(2026, 12, [
      { ...base, id: "a", hora: "09:00" },
      { ...base, id: "b", hora: "19:00" },
    ]);
    // Domingos: 6, 13, 20, 27 → 4 × 2 horarios
    expect(misas).toHaveLength(8);
    expect(misas[0].fecha).toBe("2026-12-06");
    expect(misas[0].inicia_en.toISOString()).toBe("2026-12-06T16:00:00.000Z"); // 9:00 MST
  });

  it("respeta vigencia e inactivos", () => {
    const misas = generarMisasDelMes(2026, 12, [
      { ...base, id: "a", hora: "09:00", vigente_desde: "2026-12-14" },
      { ...base, id: "b", hora: "12:00", activo: false },
      { ...base, id: "c", hora: "19:00", vigente_hasta: "2026-12-10" },
    ]);
    expect(misas.map((m) => `${m.horario_id}:${m.fecha}`)).toEqual([
      "c:2026-12-06",
      "a:2026-12-20",
      "a:2026-12-27",
    ]);
  });
});
