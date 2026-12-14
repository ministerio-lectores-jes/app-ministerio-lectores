import { describe, expect, it } from "vitest";
import {
  asignacionesMisaFija, leerAsignaciones, nombresPuesto, pideDisponibilidad, puedeOfrecerse, textoCalendario,
} from "../src/lib/calendario";
import { nombreHorario } from "../src/lib/horarios";

const H8 = "h-domingo-8";
const integrante = { id: "a", tipo: "lector_integrante", misa_fija_horario_id: null, lee_entre_semana: false };
const fija = { id: "f", tipo: "lector_misa_fija", misa_fija_horario_id: H8, lee_entre_semana: false };
const fijaEntreSemana = { ...fija, id: "g", lee_entre_semana: true };

// Domingo 3 de enero de 2027, 8:00 a. m. en Juárez = 15:00 UTC.
const domingo8 = { horario_id: H8, inicia_en: "2027-01-03T15:00:00Z", celebracion: { tipo: "domingo" } };
const domingo12 = { horario_id: "h-domingo-12", inicia_en: "2027-01-03T19:00:00Z", celebracion: { tipo: "domingo" } };
const martes = { horario_id: "h-martes", inicia_en: "2027-01-05T02:00:00Z", celebracion: { tipo: "entre_semana" } }; // lunes 7 p. m.
const especialEntreSemana = { horario_id: null, inicia_en: "2027-02-10T02:00:00Z", celebracion: { tipo: "especial" } };

describe("nombresPuesto", () => {
  it("propone nombres según cuántos lectores", () => {
    expect(nombresPuesto(2)).toEqual(["Primera lectura", "Salmo responsorial"]);
    expect(nombresPuesto(3)[2]).toBe("Segunda lectura");
    expect(nombresPuesto(5)[4]).toBe("Lectura 5");
  });
});

describe("lector de misa fija", () => {
  it("solo se ofrece para su misa", () => {
    expect(puedeOfrecerse(fija, domingo8)).toBe(true);
    expect(puedeOfrecerse(fija, domingo12)).toBe(false);
    expect(puedeOfrecerse(fija, martes)).toBe(false);
  });
  it("si también lee entre semana, se ofrece entre semana pero no en domingo ni especiales", () => {
    expect(puedeOfrecerse(fijaEntreSemana, martes)).toBe(true);
    expect(puedeOfrecerse(fijaEntreSemana, domingo12)).toBe(false);
    expect(puedeOfrecerse(fijaEntreSemana, especialEntreSemana)).toBe(false);
  });
  it("no se le pide disponibilidad de su propia misa", () => {
    expect(pideDisponibilidad(fijaEntreSemana, domingo8)).toBe(false);
    expect(pideDisponibilidad(fijaEntreSemana, martes)).toBe(true);
    expect(pideDisponibilidad(integrante, domingo8)).toBe(true);
  });
});

describe("asignacionesMisaFija", () => {
  const misa = (id: string, base: typeof domingo8, puestos: { orden: number; persona_id: string | null }[], n = 3) =>
    ({ id, ...base, lectores_requeridos: n, cancelada: false, puestos });

  it("pone a cada uno en el primer puesto libre de su misa", () => {
    const r = asignacionesMisaFija(
      [misa("m1", domingo8, [{ orden: 1, persona_id: "a" }]), misa("m2", domingo12, [])],
      [fija, fijaEntreSemana, integrante],
    );
    expect(r).toEqual([
      { misa_id: "m1", orden: 2, persona_id: "f" },
      { misa_id: "m1", orden: 3, persona_id: "g" },
    ]);
  });
  it("no repite a quien ya está ni pasa del cupo", () => {
    const r = asignacionesMisaFija(
      [misa("m1", domingo8, [{ orden: 2, persona_id: "f" }], 2)],
      [fija, fijaEntreSemana, { ...fija, id: "h" }],
    );
    expect(r).toEqual([{ misa_id: "m1", orden: 1, persona_id: "g" }]);
  });
  it("ignora misas canceladas", () => {
    expect(asignacionesMisaFija([{ ...misa("m1", domingo8, []), cancelada: true }], [fija])).toEqual([]);
  });
});

describe("leerAsignaciones", () => {
  const id1 = "11111111-1111-1111-1111-111111111111";
  const id2 = "22222222-2222-2222-2222-222222222222";
  it("lee nombre y persona de cada renglón", () => {
    const f = new FormData();
    f.set("nombre_1", "  Primera   lectura "); f.set("persona_1", id1);
    f.set("nombre_2", ""); f.set("persona_2", "");
    expect(leerAsignaciones(f, 2)).toEqual({
      ok: true,
      filas: [
        { orden: 1, nombre: "Primera lectura", persona_id: id1 },
        { orden: 2, nombre: "Salmo responsorial", persona_id: null },
      ],
    });
  });
  it("rechaza a la misma persona dos veces", () => {
    const f = new FormData();
    f.set("persona_1", id2); f.set("persona_2", id2);
    expect(leerAsignaciones(f, 2).ok).toBe(false);
  });
});

describe("textoCalendario", () => {
  it("arma el texto para WhatsApp por día", () => {
    const t = textoCalendario("enero 2027", [{
      inicia_en: domingo8.inicia_en, lugar: "Templo", cancelada: false, celebracion: { nombre: "Domingo 3 de enero" },
      puestos: [{ orden: 2, nombre: "Salmo responsorial", apodo: null }, { orden: 1, nombre: "Primera lectura", apodo: "Mary" }],
    }]);
    expect(t).toContain("*Domingo 3 de enero*");
    expect(t).toContain("• Primera lectura: Mary");
    expect(t).toContain("• Salmo responsorial: (por asignar)");
    expect(t.indexOf("Primera")).toBeLessThan(t.indexOf("Salmo"));
  });
});

describe("nombreHorario", () => {
  it("muestra día, hora y lugar", () => {
    expect(nombreHorario({ dia_semana: 0, hora: "08:00:00", lugar: "Templo" })).toBe("Domingo 8:00 a. m. · Templo");
    expect(nombreHorario({ dia_semana: 3, hora: "19:30", lugar: "Capilla" })).toBe("Miércoles 7:30 p. m. · Capilla");
  });
});

import { celdasDelMes, faltanEnMisa, siguientePendiente } from "../src/lib/calendario";

describe("vista por día", () => {
  it("cuenta lo que falta; 'No podré' cuenta como faltante", () => {
    expect(faltanEnMisa({ cancelada: false, lectores_requeridos: 3, puestos: [
      { orden: 1, persona_id: "a", estado: "asignada" },
      { orden: 2, persona_id: "b", estado: "cancelada" },
    ] })).toBe(2);
    expect(faltanEnMisa({ cancelada: true, lectores_requeridos: 3, puestos: [] })).toBe(0);
  });
  it("arma las semanas de domingo a sábado", () => {
    const c = celdasDelMes(2027, 1); // 1 de enero de 2027 es viernes
    expect(c.slice(0, 6)).toEqual([null, null, null, null, null, "2027-01-01"]);
    expect(c.length % 7).toBe(0);
    expect(c.filter(Boolean).length).toBe(31);
  });
  it("encuentra el siguiente día pendiente", () => {
    const f = new Map([["2027-01-03", 0], ["2027-01-10", 2], ["2027-01-17", 1]]);
    expect(siguientePendiente(f, null)).toBe("2027-01-10");
    expect(siguientePendiente(f, "2027-01-10")).toBe("2027-01-17");
    expect(siguientePendiente(f, "2027-01-17")).toBe("2027-01-10");
    expect(siguientePendiente(new Map([["2027-01-03", 0]]), null)).toBeNull();
  });
});

import { vecesPorLector } from "../src/lib/calendario";

describe("vecesPorLector", () => {
  const misa = (cancelada: boolean, ...apodos: (string | null)[]) => ({
    inicia_en: "2026-12-06T15:00:00Z", lugar: "Templo", cancelada, celebracion: null,
    puestos: apodos.map((apodo, i) => ({ orden: i + 1, nombre: `L${i + 1}`, apodo })),
  });
  it("cuenta por persona, de más a menos, sin misas canceladas ni puestos vacíos", () => {
    expect(vecesPorLector([misa(false, "Mary", "Juanito"), misa(false, "Mary", null), misa(true, "Juanito", "Ana")]))
      .toEqual([["Mary", 2], ["Juanito", 1]]);
  });
});

import { esDomingoOFiesta, nombreCortoPuesto } from "../src/lib/calendario";

describe("esDomingoOFiesta", () => {
  const z = "America/Ciudad_Juarez";
  it("incluye domingos, sábado vespertino y celebraciones especiales", () => {
    expect(esDomingoOFiesta({ inicia_en: "2026-12-06T19:00:00Z", celebracion: { tipo: "domingo" } }, z)).toBe(true);
    expect(esDomingoOFiesta({ inicia_en: "2026-12-06T01:00:00Z", celebracion: { tipo: "entre_semana" } }, z)).toBe(true); // sáb 5, 6 pm
    expect(esDomingoOFiesta({ inicia_en: "2026-12-12T15:00:00Z", celebracion: { tipo: "especial" } }, z)).toBe(true);
  });
  it("deja fuera entre semana y el sábado por la mañana", () => {
    expect(esDomingoOFiesta({ inicia_en: "2026-12-09T15:00:00Z", celebracion: { tipo: "entre_semana" } }, z)).toBe(false);
    expect(esDomingoOFiesta({ inicia_en: "2026-12-19T15:00:00Z", celebracion: { tipo: "entre_semana" } }, z)).toBe(false);
  });
});

describe("nombreCortoPuesto", () => {
  it("abrevia los nombres de siempre", () => {
    expect(["Primera lectura", "Salmo responsorial", "Segunda lectura", "Lectura 4"].map((n, i) => nombreCortoPuesto(n, i + 1)))
      .toEqual(["1a", "Salmo", "2a", "Lectura 4"]);
  });
});

import { leerGrupo } from "../src/lib/horarios";

describe("misas a cargo de otro grupo", () => {
  const misa = { horario_id: "h1", inicia_en: "2026-12-06T21:00:00Z", celebracion: { tipo: "domingo" }, grupo: "Pastoral Juvenil" };
  const lector = { id: "p1", tipo: "lector_integrante", misa_fija_horario_id: null, lee_entre_semana: false };
  const fijo = { id: "p2", tipo: "lector_misa_fija", misa_fija_horario_id: "h1", lee_entre_semana: false };

  it("no se le ofrecen a nadie del ministerio, ni siquiera al lector de misa fija", () => {
    expect(puedeOfrecerse(lector, misa)).toBe(false);
    expect(puedeOfrecerse(fijo, misa)).toBe(false);
    expect(asignacionesMisaFija([{ ...misa, id: "m1", lectores_requeridos: 3, cancelada: false, puestos: [] }], [fijo])).toEqual([]);
  });
  it("no cuentan como faltantes", () => {
    expect(faltanEnMisa({ cancelada: false, grupo: "Pastoral Juvenil", lectores_requeridos: 3, puestos: [] })).toBe(0);
  });
  it("en el texto para WhatsApp aparece el grupo en lugar de los puestos", () => {
    const t = textoCalendario("diciembre 2026", [{ inicia_en: misa.inicia_en, lugar: "Templo", cancelada: false, celebracion: null, grupo: "Pastoral Juvenil", puestos: [] }]);
    expect(t).toContain("• Lecturas: Pastoral Juvenil");
  });
  it("leerGrupo limpia espacios y vacío es null", () => {
    expect(leerGrupo("  Pastoral   Juvenil ")).toBe("Pastoral Juvenil");
    expect(leerGrupo("   ")).toBeNull();
    expect(leerGrupo(null)).toBeNull();
  });
});
