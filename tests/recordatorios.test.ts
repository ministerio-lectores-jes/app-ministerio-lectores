import { describe, expect, it } from "vitest";
import { accionPendiente, calcularRecordatorios, enSilencio } from "@/lib/recordatorios";
import { localAUtc, partesLocales } from "@/lib/zona-horaria";

const Z = "America/Ciudad_Juarez";
const misa = (anio: number, mes: number, dia: number, hora: number, minuto = 0) =>
  localAUtc({ anio, mes, dia, hora, minuto }, Z);
const local = (d: Date) => {
  const p = partesLocales(d, Z);
  return `${p.anio}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")} ${String(p.hora).padStart(2, "0")}:${String(p.minuto).padStart(2, "0")}`;
};

describe("horario de silencio", () => {
  it("cubre de 10 p. m. a 7 a. m.", () => {
    expect(enSilencio(22)).toBe(true);
    expect(enSilencio(3)).toBe(true);
    expect(enSilencio(6)).toBe(true);
    expect(enSilencio(7)).toBe(false);
    expect(enSilencio(21)).toBe(false);
  });
});

describe("calcularRecordatorios", () => {
  it("misa 4:00 p. m.: el primero sale 24 h antes, 4:00 p. m. del día anterior", () => {
    const [r24, r1] = calcularRecordatorios(misa(2026, 12, 6, 16));
    expect(r24.tipo).toBe("previo_15h");
    expect(local(r24.programadoPara)).toBe("2026-12-05 16:00");
    expect(r24.ajustadoPorSilencio).toBe(false);
    expect(local(r1.programadoPara)).toBe("2026-12-06 15:00");
  });

  it("misa 7:00 p. m.: 7:00 p. m. del día anterior, sin ajuste", () => {
    const [r24] = calcularRecordatorios(misa(2026, 12, 6, 19));
    expect(local(r24.programadoPara)).toBe("2026-12-05 19:00");
    expect(r24.ajustadoPorSilencio).toBe(false);
  });

  it("misa 6:00 a. m.: 6:00 a. m. del día anterior está en silencio, se adelanta a 9:00 p. m. de dos días antes", () => {
    const [r24] = calcularRecordatorios(misa(2026, 12, 6, 6));
    expect(local(r24.programadoPara)).toBe("2026-12-04 21:00");
    expect(r24.ajustadoPorSilencio).toBe(true);
  });

  it("misa 11:00 p. m.: 11:00 p. m. del día anterior está en silencio, se adelanta a 9:00 p. m. de ese día", () => {
    const [r24] = calcularRecordatorios(misa(2026, 12, 24, 23));
    expect(local(r24.programadoPara)).toBe("2026-12-23 21:00");
    expect(r24.ajustadoPorSilencio).toBe(true);
  });

  it("misa 7:00 a. m.: el de 1 h se envía a las 6:00 a. m. aunque sea temprano", () => {
    const [, r1] = calcularRecordatorios(misa(2026, 12, 6, 7));
    expect(local(r1.programadoPara)).toBe("2026-12-06 06:00");
  });

  it("misa del 1 de enero 7:00 p. m.: el primero sale el 31 de diciembre", () => {
    const [r24] = calcularRecordatorios(misa(2027, 1, 1, 19));
    expect(local(r24.programadoPara)).toBe("2026-12-31 19:00");
  });

  it("respeta el cambio de horario de verano (marzo)", () => {
    // 8 de marzo de 2026: inicia horario de verano en Cd. Juárez; ese día dura 23 horas
    const [r24, r1] = calcularRecordatorios(misa(2026, 3, 8, 19));
    expect(local(r24.programadoPara)).toBe("2026-03-07 18:00");
    expect(local(r1.programadoPara)).toBe("2026-03-08 18:00");
  });
});

describe("accionPendiente", () => {
  const inicio = new Date("2026-12-06T16:00:00Z");
  const prog = new Date("2026-12-06T15:00:00Z");
  it("espera antes de la hora", () => {
    expect(accionPendiente(prog, inicio, new Date("2026-12-06T14:59:00Z"))).toBe("esperar");
  });
  it("envía si ya es hora y la misa no ha empezado", () => {
    expect(accionPendiente(prog, inicio, new Date("2026-12-06T15:30:00Z"))).toBe("enviar");
  });
  it("omite si la misa ya empezó", () => {
    expect(accionPendiente(prog, inicio, new Date("2026-12-06T16:00:00Z"))).toBe("omitir");
  });
});
