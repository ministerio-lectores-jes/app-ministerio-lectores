import { describe, expect, it } from "vitest";
import { horaHabil, leeranContigo, tocaRecordarDisponibilidad } from "@/lib/envio-whatsapp";

describe("leeranContigo", () => {
  it("arma la línea {{6}} del recordatorio", () => {
    expect(leeranContigo([])).toBe("Por ahora eres el único lector asignado a esta misa.");
    expect(leeranContigo(["Mary"])).toBe("Leerá contigo: Mary.");
    expect(leeranContigo(["Mary", "Chava"])).toBe("Leerán contigo: Mary y Chava.");
    expect(leeranContigo(["Mary", "Chava", "Rosy"])).toBe("Leerán contigo: Mary, Chava y Rosy.");
  });
});

describe("tocaRecordarDisponibilidad", () => {
  const periodo = { cerrado: false, cierra_en: "2026-12-26T06:59:59Z" }; // fin del 25 dic en Juárez
  const inv = { enviado_en: "2026-12-15T17:00:00Z", veces: 1 };

  it("recuerda una vez cuando faltan 4 días o menos", () => {
    expect(tocaRecordarDisponibilidad(periodo, inv, false, new Date("2026-12-22T17:00:00Z"))).toBe(true);
    expect(tocaRecordarDisponibilidad(periodo, inv, false, new Date("2026-12-20T17:00:00Z"))).toBe(false);
  });
  it("no recuerda a quien ya respondió, ya fue recordado o nunca fue invitado", () => {
    const ahora = new Date("2026-12-23T17:00:00Z");
    expect(tocaRecordarDisponibilidad(periodo, inv, true, ahora)).toBe(false);
    expect(tocaRecordarDisponibilidad(periodo, { ...inv, veces: 2 }, false, ahora)).toBe(false);
    expect(tocaRecordarDisponibilidad(periodo, undefined, false, ahora)).toBe(false);
  });
  it("no recuerda si la invitación salió hace menos de un día o ya cerró", () => {
    expect(tocaRecordarDisponibilidad(periodo, { ...inv, enviado_en: "2026-12-23T10:00:00Z" }, false, new Date("2026-12-23T17:00:00Z"))).toBe(false);
    expect(tocaRecordarDisponibilidad({ ...periodo, cerrado: true }, inv, false, new Date("2026-12-23T17:00:00Z"))).toBe(false);
  });
});

describe("horaHabil", () => {
  it("solo de 9 a. m. a 9 p. m. en Juárez", () => {
    expect(horaHabil(new Date("2026-12-15T17:00:00Z"), "America/Ciudad_Juarez")).toBe(true); // 10 a. m.
    expect(horaHabil(new Date("2026-12-15T05:00:00Z"), "America/Ciudad_Juarez")).toBe(false); // 10 p. m.
  });
});
