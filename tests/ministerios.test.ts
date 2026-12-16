import { describe, expect, it } from "vitest";
import { textoAvisoGrupo, validarMinisterio } from "../src/lib/ministerios";

const form = (datos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(datos)) f.set(k, v);
  return f;
};

describe("validarMinisterio", () => {
  it("acepta nombre, responsable y celular", () => {
    const r = validarMinisterio(form({ nombre: " Pastoral  Juvenil ", responsable: "Ana López", celular: "656 123 4567", acepta_mensajes: "on", activo: "on" }));
    expect(r).toEqual({ ok: true, datos: { nombre: "Pastoral Juvenil", responsable: "Ana López", celular: "+526561234567", acepta_mensajes: true, activo: true } });
  });
  it("el responsable y el celular son opcionales", () => {
    const r = validarMinisterio(form({ nombre: "Coro", activo: "on" }));
    expect(r.ok && r.datos.celular).toBe(null);
  });
  it("pide nombre, celular válido y responsable si hay celular", () => {
    const r = validarMinisterio(form({ nombre: "", celular: "123" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["celular", "nombre"]);
    const r2 = validarMinisterio(form({ nombre: "Coro", celular: "6561234567" }));
    expect(!r2.ok && r2.errores.responsable).toBeTruthy();
  });
});

describe("textoAvisoGrupo", () => {
  it("lista las misas del grupo en el mes", () => {
    const t = textoAvisoGrupo("Ana López", "Pastoral Juvenil", "enero 2027", [
      { dia: "domingo 3 de enero", hora: "2:00 p. m." },
      { dia: "domingo 10 de enero", hora: "2:00 p. m." },
    ]);
    expect(t).toContain("Hola Ana,");
    expect(t).toContain("Pastoral Juvenil tiene a su cargo las lecturas");
    expect(t).toContain("• domingo 10 de enero, 2:00 p. m.");
  });
});
