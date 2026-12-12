import { describe, expect, it } from "vitest";
import { mismoApodo, mostrarCelular, mostrarCumple, nombreParaSaludo, normalizarCelular, validarIntegrante } from "../src/lib/integrantes";

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

const valido = {
  nombre: "  María   López ",
  apodo: " Mary ",
  celular: "656 123 4567",
  tipo: "lector_integrante",
  cumple_dia: "15",
  cumple_mes: "8",
  cumple_anio: "",
  activo: "on",
};

describe("normalizarCelular", () => {
  it("agrega +52 a 10 dígitos", () => {
    expect(normalizarCelular("656 123 4567")).toBe("+526561234567");
    expect(normalizarCelular("(656) 123-45-67")).toBe("+526561234567");
  });
  it("acepta lada de México y el formato antiguo con 1", () => {
    expect(normalizarCelular("+52 656 123 4567")).toBe("+526561234567");
    expect(normalizarCelular("5216561234567")).toBe("+526561234567");
  });
  it("acepta otros países si empiezan con +", () => {
    expect(normalizarCelular("+1 915 555 0123")).toBe("+19155550123");
  });
  it("rechaza números incompletos", () => {
    expect(normalizarCelular("656 123")).toBeNull();
    expect(normalizarCelular("")).toBeNull();
  });
  it("muestra el celular de México en grupos", () => {
    expect(mostrarCelular("+526561234567")).toBe("656 123 4567");
    expect(mostrarCelular("+19155550123")).toBe("+19155550123");
  });
});

describe("validarIntegrante", () => {
  it("acepta un integrante válido sin año de cumpleaños", () => {
    const r = validarIntegrante(formulario(valido), 2026);
    expect(r).toEqual({
      ok: true,
      datos: {
        nombre: "María López",
        apodo: "Mary",
        celular: "+526561234567",
        tipo: "lector_integrante",
        cumple_dia: 15,
        cumple_mes: 8,
        cumple_anio: null,
        activo: true,
        acepta_mensajes: false,
        misa_fija_horario_id: null,
        lee_entre_semana: false,
        recibe_avisos: false,
      },
    });
  });

  it("exige día y mes del cumpleaños", () => {
    const r = validarIntegrante(formulario({ ...valido, cumple_dia: "", cumple_mes: "" }), 2026);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.cumple_mes).toBeDefined();
    const r2 = validarIntegrante(formulario({ ...valido, cumple_dia: "" }), 2026);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.errores.cumple_dia).toBeDefined();
  });

  it("permite 29 de febrero sin año y lo rechaza en año no bisiesto", () => {
    expect(validarIntegrante(formulario({ ...valido, cumple_dia: "29", cumple_mes: "2" }), 2026).ok).toBe(true);
    expect(validarIntegrante(formulario({ ...valido, cumple_dia: "29", cumple_mes: "2", cumple_anio: "2000" }), 2026).ok).toBe(true);
    expect(validarIntegrante(formulario({ ...valido, cumple_dia: "29", cumple_mes: "2", cumple_anio: "1999" }), 2026).ok).toBe(false);
    expect(validarIntegrante(formulario({ ...valido, cumple_dia: "31", cumple_mes: "4" }), 2026).ok).toBe(false);
  });

  it("rechaza tipo desconocido, nombre vacío y año futuro", () => {
    const r = validarIntegrante(formulario({ ...valido, tipo: "fijo", nombre: " ", cumple_anio: "2030" }), 2026);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["cumple_anio", "nombre", "tipo"]);
  });

  it("acepta los seis tipos del ministerio", () => {
    for (const tipo of ["lector_integrante", "lector_apoyo", "parroco", "vicario", "diacono", "coordinador_general"]) {
      expect(validarIntegrante(formulario({ ...valido, tipo }), 2026).ok).toBe(true);
    }
  });

  it("exige el apodo", () => {
    const r = validarIntegrante(formulario({ ...valido, apodo: "  " }), 2026);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.apodo).toBeDefined();
  });

  it("lee las casillas de activo y permiso de mensajes", () => {
    const r = validarIntegrante(formulario({ ...valido, activo: "", acepta_mensajes: "on" }), 2026);
    expect(r.ok && r.datos.activo).toBe(false);
    expect(r.ok && r.datos.acepta_mensajes).toBe(true);
  });
});

describe("mostrarCumple", () => {
  it("muestra el año solo si existe", () => {
    expect(mostrarCumple(15, 8, null)).toBe("15 de agosto");
    expect(mostrarCumple(1, 12, 1980)).toBe("1 de diciembre de 1980");
  });
});

describe("nombreParaSaludo", () => {
  it("usa el apodo y, si falta, el primer nombre", () => {
    expect(nombreParaSaludo({ nombre: "María López", apodo: "Mary" })).toBe("Mary");
    expect(nombreParaSaludo({ nombre: "María López", apodo: null })).toBe("María");
  });
});

describe("lector de misa fija", () => {
  const horario = "0b6d6f3e-2a49-4c55-9a51-3b2c6a0f7e11";
  it("exige elegir su misa fija", () => {
    const r = validarIntegrante(formulario({ ...valido, tipo: "lector_misa_fija" }), 2026);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.misa_fija_horario_id).toBeDefined();
  });
  it("guarda la misa fija, entre semana y avisos", () => {
    const r = validarIntegrante(formulario({
      ...valido, tipo: "lector_misa_fija", misa_fija_horario_id: horario, lee_entre_semana: "on", recibe_avisos: "on",
    }), 2026);
    expect(r.ok && r.datos).toMatchObject({ misa_fija_horario_id: horario, lee_entre_semana: true, recibe_avisos: true });
  });
  it("a los demás tipos no les guarda misa fija", () => {
    const r = validarIntegrante(formulario({ ...valido, misa_fija_horario_id: horario, lee_entre_semana: "on" }), 2026);
    expect(r.ok && r.datos).toMatchObject({ misa_fija_horario_id: null, lee_entre_semana: false });
  });
});

describe("mismoApodo", () => {
  it("no distingue mayúsculas, acentos ni espacios", () => {
    expect(mismoApodo("Mary", " mary ")).toBe(true);
    expect(mismoApodo("José", "jose")).toBe(true);
    expect(mismoApodo("Mary", "Mary L.")).toBe(false);
  });
});
