import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { firmaValida, leerPayload, paraApi, payloadAyudaSi, payloadConfirmar } from "@/lib/whatsapp";

describe("webhook de WhatsApp", () => {
  it("valida la firma HMAC", () => {
    const cuerpo = '{"hola":1}';
    const firma = "sha256=" + crypto.createHmac("sha256", "s3creto").update(cuerpo).digest("hex");
    expect(firmaValida(cuerpo, firma, "s3creto")).toBe(true);
    expect(firmaValida(cuerpo, firma, "otro")).toBe(false);
    expect(firmaValida(cuerpo, null, "s3creto")).toBe(false);
  });

  it("lee los payloads de los botones", () => {
    const id = "11111111-2222-3333-4444-555555555555";
    expect(leerPayload(payloadConfirmar(id))).toEqual({ accion: "confirmar", id });
    expect(leerPayload(payloadAyudaSi(id))).toEqual({ accion: "ayuda_si", id });
    expect(leerPayload("otra cosa")).toBeNull();
  });
});

describe("paraApi", () => {
  it("deja solo los dígitos", () => {
    expect(paraApi("+52 656 123 4567")).toBe("526561234567");
  });
});
