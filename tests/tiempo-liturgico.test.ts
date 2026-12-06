import { describe, expect, it } from "vitest";
import {
  bautismoDelSenor, domingoDePascua, primerDomingoDeAdviento, tiempoLiturgico,
} from "../src/lib/tiempo-liturgico";

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const de = (a: number, m: number, d: number) => {
  const r = tiempoLiturgico(a, m, d);
  return `${r.nombre} · ${r.color}`;
};

describe("fechas clave", () => {
  it("calcula el Domingo de Pascua", () => {
    expect(iso(domingoDePascua(2025))).toBe("2025-04-20");
    expect(iso(domingoDePascua(2026))).toBe("2026-04-05");
    expect(iso(domingoDePascua(2027))).toBe("2027-03-28");
  });
  it("calcula el primer domingo de Adviento", () => {
    expect(iso(primerDomingoDeAdviento(2025))).toBe("2025-11-30");
    expect(iso(primerDomingoDeAdviento(2026))).toBe("2026-11-29");
    expect(iso(primerDomingoDeAdviento(2027))).toBe("2027-11-28");
  });
  it("calcula el Bautismo del Señor con la Epifanía de México", () => {
    expect(iso(bautismoDelSenor(2026))).toBe("2026-01-11"); // Epifanía 4 ene
    expect(iso(bautismoDelSenor(2027))).toBe("2027-01-10"); // Epifanía 3 ene
    expect(iso(bautismoDelSenor(2023))).toBe("2023-01-09"); // Epifanía 8 ene → lunes
  });
});

describe("tiempoLiturgico", () => {
  it("diciembre de 2026", () => {
    expect(de(2026, 11, 28)).toBe("Tiempo Ordinario · verde");
    expect(de(2026, 11, 29)).toBe("Tiempo de Adviento · morado");
    expect(de(2026, 12, 5)).toBe("Tiempo de Adviento · morado");
    expect(de(2026, 12, 13)).toBe("Domingo Gaudete · rosa");
    expect(de(2026, 12, 24)).toBe("Tiempo de Adviento · morado");
    expect(de(2026, 12, 25)).toBe("Tiempo de Navidad · blanco");
  });
  it("enero de 2027", () => {
    expect(de(2027, 1, 10)).toBe("Tiempo de Navidad · blanco");
    expect(de(2027, 1, 11)).toBe("Tiempo Ordinario · verde");
  });
  it("Cuaresma y Pascua de 2027", () => {
    expect(de(2027, 2, 9)).toBe("Tiempo Ordinario · verde");
    expect(de(2027, 2, 10)).toBe("Tiempo de Cuaresma · morado"); // Miércoles de Ceniza
    expect(de(2027, 3, 7)).toBe("Domingo Laetare · rosa");
    expect(de(2027, 3, 21)).toBe("Domingo de Ramos · rojo");
    expect(de(2027, 3, 25)).toBe("Triduo Pascual · blanco");
    expect(de(2027, 3, 26)).toBe("Viernes Santo · rojo");
    expect(de(2027, 3, 28)).toBe("Tiempo de Pascua · blanco");
    expect(de(2027, 5, 15)).toBe("Tiempo de Pascua · blanco");
    expect(de(2027, 5, 16)).toBe("Pentecostés · rojo");
    expect(de(2027, 5, 17)).toBe("Tiempo Ordinario · verde");
  });
});
