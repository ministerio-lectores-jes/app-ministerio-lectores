import { describe, expect, it } from "vitest";
import {
  agruparPorDia, enlaceWhatsApp, fechaLocal, finDelDia, misasDeDiasMarcados, leerMes, lectoresSugeridos, mesSiguiente,
  nombreDia, periodoAbierto, rangoDelMes, textoInvitacion,
} from "@/lib/disponibilidad";
import { generarMisasDelMes } from "@/lib/horarios";

const Z = "America/Ciudad_Juarez";

describe("meses", () => {
  it("mes siguiente cruza el año", () => {
    expect(mesSiguiente(new Date("2026-12-11T20:00:00Z"), Z)).toEqual({ anio: 2027, mes: 1 });
    // 31 de marzo 11 p. m. en Juárez sigue siendo marzo aunque en UTC ya sea abril
    expect(mesSiguiente(new Date("2027-04-01T05:00:00Z"), Z)).toEqual({ anio: 2027, mes: 4 });
  });
  it("leerMes", () => {
    expect(leerMes("2027-01")).toEqual({ anio: 2027, mes: 1 });
    expect(leerMes("2027-13")).toBeNull();
    expect(leerMes(undefined)).toBeNull();
  });
  it("rango del mes en hora local", () => {
    const { desde, hasta } = rangoDelMes(2026, 12, Z);
    expect(desde.toISOString()).toBe("2026-12-01T07:00:00.000Z");
    expect(hasta.toISOString()).toBe("2027-01-01T07:00:00.000Z");
  });
});

describe("textos", () => {
  it("nombre del día", () => {
    expect(nombreDia("2026-12-06")).toBe("Domingo 6 de diciembre");
    expect(nombreDia("2026-12-24")).toBe("Jueves 24 de diciembre");
  });
  it("enlace de WhatsApp con el mensaje", () => {
    const url = enlaceWhatsApp("+526561234567", textoInvitacion("Mary", "enero 2027", "https://x/d/1", "25 de diciembre"));
    expect(url.startsWith("https://wa.me/526561234567?text=Hola%20Mary")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toContain("https://x/d/1");
  });
});

describe("misas y lectores", () => {
  it("Navidad pide al menos 4", () => {
    expect(lectoresSugeridos("2026-12-25", 3)).toBe(4);
    expect(lectoresSugeridos("2026-12-24", 2)).toBe(4);
    expect(lectoresSugeridos("2026-12-27", 3)).toBe(3);
    expect(lectoresSugeridos("2026-12-25", 5)).toBe(5);
  });
  it("las misas generadas llevan los lectores del horario", () => {
    const [m] = generarMisasDelMes(2027, 1, [{
      id: "a", dia_semana: 3, hora: "19:00", lugar: "Capilla", lectores_requeridos: 2,
      vigente_desde: "2026-01-01", vigente_hasta: null, activo: true,
    }], Z);
    expect(m).toMatchObject({ fecha: "2027-01-06", lectores_requeridos: 2, lugar: "Capilla" });
  });
  it("agrupa por día local", () => {
    const g = agruparPorDia([
      { inicia_en: "2026-12-07T02:00:00Z" }, // 6 dic 7 p. m.
      { inicia_en: "2026-12-06T16:00:00Z" }, // 6 dic 9 a. m.
      { inicia_en: "2026-12-07T16:00:00Z" },
    ], Z);
    expect(g.map(([f, l]) => `${f}:${l.length}`)).toEqual(["2026-12-06:2", "2026-12-07:1"]);
  });
});

describe("periodo", () => {
  it("fecha límite al final del día", () => {
    expect(finDelDia("2026-12-25", Z)!.toISOString()).toBe("2026-12-26T06:59:00.000Z");
    expect(fechaLocal(finDelDia("2026-12-25", Z)!, Z)).toBe("2026-12-25");
    expect(finDelDia("25/12", Z)).toBeNull();
  });
  it("abierto o cerrado", () => {
    const ahora = new Date("2026-12-20T00:00:00Z");
    expect(periodoAbierto({ cerrado: false, cierra_en: "2026-12-26T06:59:00Z" }, ahora)).toBe(true);
    expect(periodoAbierto({ cerrado: true, cierra_en: "2026-12-26T06:59:00Z" }, ahora)).toBe(false);
    expect(periodoAbierto({ cerrado: false, cierra_en: "2026-12-19T00:00:00Z" }, ahora)).toBe(false);
  });
  it("un día marcado incluye todas sus misas", () => {
    const f = new FormData();
    f.append("dia", "2026-12-06"); f.append("dia", "2026-12-31");
    const misas = [
      { id: "a", inicia_en: "2026-12-06T16:00:00Z" }, // 6 dic 9 a. m.
      { id: "b", inicia_en: "2026-12-07T01:00:00Z" }, // 6 dic 6 p. m. (ya 7 en UTC)
      { id: "c", inicia_en: "2026-12-13T16:00:00Z" },
    ];
    expect([...misasDeDiasMarcados(f, misas, Z)].sort()).toEqual(["a", "b"]);
  });
});

import { faltanDisponibles, leerPaso, pasoInicial, textoPedirAyuda, textoRecordatorioDisponibilidad } from "../src/lib/disponibilidad";

describe("pantalla de disponibilidad en pasos", () => {
  it("abre en el paso que toca", () => {
    expect(pasoInicial(true, 0, 0)).toBe(1);
    expect(pasoInicial(true, 0, 3)).toBe(2);
    expect(pasoInicial(true, 5, 0)).toBe(2);
    expect(pasoInicial(false, 0, 0)).toBe(3);
  });
  it("lee el paso de la dirección", () => {
    expect(leerPaso("2")).toBe(2);
    expect(leerPaso("4")).toBeNull();
    expect(leerPaso(undefined)).toBeNull();
  });
  it("cuenta disponibles y asignados sin repetir", () => {
    const m = { cancelada: false, grupo: null, lectores_requeridos: 3 };
    expect(faltanDisponibles(m, ["a", "b"])).toBe(1);
    expect(faltanDisponibles(m, ["a", "b"], ["b", "c"])).toBe(0);
    expect(faltanDisponibles({ ...m, grupo: "Pastoral Juvenil" }, [])).toBe(0);
    expect(faltanDisponibles({ ...m, cancelada: true }, [])).toBe(0);
  });
  it("arma los mensajes", () => {
    expect(textoRecordatorioDisponibilidad("Luis", "enero 2027", "https://x/d/1", "25 de diciembre"))
      .toBe("Hola Luis, te recuerdo marcar tus días para enero 2027; se cierra el 25 de diciembre: https://x/d/1 ¡Gracias!");
    expect(textoPedirAyuda("Chava", "Sábado 16 de enero", "6:00 p.m."))
      .toContain("nos falta un lector el sábado 16 de enero a las 6:00 p.m.");
  });
});
