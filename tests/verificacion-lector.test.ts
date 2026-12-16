import { describe, expect, it } from "vitest";
import { digitosCoinciden, firmaValida, firmaVerificacion, nombreCookie, ultimosDigitos } from "../src/lib/verificacion-lector";

const TOKEN = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";

describe("verificación con los últimos 4 dígitos", () => {
  it("toma los últimos 4 dígitos del celular guardado", () => {
    expect(ultimosDigitos("+526561234567")).toBe("4567");
    expect(ultimosDigitos(null)).toBeNull();
  });
  it("acepta los dígitos correctos aunque traigan espacios", () => {
    expect(digitosCoinciden("45 67", "+526561234567")).toBe(true);
  });
  it("rechaza dígitos equivocados, incompletos o de más", () => {
    expect(digitosCoinciden("4568", "+526561234567")).toBe(false);
    expect(digitosCoinciden("567", "+526561234567")).toBe(false);
    expect(digitosCoinciden("34567", "+526561234567")).toBe(false);
    expect(digitosCoinciden("", null)).toBe(false);
  });
  it("la cookie vale solo para ese enlace y ese celular", () => {
    const firma = firmaVerificacion(TOKEN, "+526561234567", "secreto");
    expect(firmaValida(firma, TOKEN, "+526561234567", "secreto")).toBe(true);
    expect(firmaValida(firma, TOKEN, "+526569999999", "secreto")).toBe(false);
    expect(firmaValida(firma, TOKEN.replace("3f", "4f"), "+526561234567", "secreto")).toBe(false);
    expect(firmaValida("cualquiercosa", TOKEN, "+526561234567", "secreto")).toBe(false);
    expect(firmaValida(undefined, TOKEN, "+526561234567", "secreto")).toBe(false);
  });
  it("el nombre de la cookie sale del enlace", () => {
    expect(nombreCookie(TOKEN)).toBe("verif_3f2a9c1e5b7d4e8a9c217d4e5f6a8b90");
  });
});
