import crypto from "node:crypto";

/**
 * Cliente mínimo de WhatsApp Business Cloud API (oficial de Meta).
 * Los mensajes que inicia la app deben usar plantillas aprobadas por Meta.
 */

const API = "https://graph.facebook.com/v21.0";

export interface ParametrosPlantilla {
  para: string; // E.164 sin "+", p. ej. 5216561234567
  plantilla: string; // nombre aprobado en Meta, p. ej. "recordatorio_lectura"
  idioma?: string; // "es_MX"
  variables: string[]; // {{1}}, {{2}}, ...
  /** Payloads para botones de respuesta rápida, en orden. */
  botones?: string[];
  /** Parte variable de un botón con URL dinámica (p. ej. el token del enlace personal). */
  botonUrl?: string;
}

/** ¿Están cargadas en Netlify las claves para enviar por la API de WhatsApp? */
export function whatsappConfigurado(): boolean {
  return !!process.env.WHATSAPP_PHONE_NUMBER_ID && !!process.env.WHATSAPP_ACCESS_TOKEN;
}

/** Celular E.164 ("+526561234567") al formato que pide la API ("526561234567"). */
export const paraApi = (celular: string) => celular.replace(/\D/g, "");

export async function enviarPlantilla(p: ParametrosPlantilla): Promise<{ id: string }> {
  const components: unknown[] = [
    { type: "body", parameters: p.variables.map((text) => ({ type: "text", text })) },
    ...(p.botones ?? []).map((payload, index) => ({
      type: "button",
      sub_type: "quick_reply",
      index: String(index),
      parameters: [{ type: "payload", payload }],
    })),
    ...(p.botonUrl !== undefined
      ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: p.botonUrl }] }]
      : []),
  ];

  return enviar({
    to: p.para,
    type: "template",
    template: { name: p.plantilla, language: { code: p.idioma ?? "es_MX" }, components },
  });
}

/**
 * Mensaje de texto libre. Meta solo lo permite dentro de las 24 horas siguientes a
 * un mensaje de la persona (por ejemplo, para contestarle cuando toca un botón).
 */
export function enviarTexto(para: string, texto: string): Promise<{ id: string }> {
  return enviar({ to: para, type: "text", text: { body: texto } });
}

async function enviar(mensaje: Record<string, unknown>): Promise<{ id: string }> {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!phoneId || !token) throw new Error("Faltan WHATSAPP_PHONE_NUMBER_ID o WHATSAPP_ACCESS_TOKEN");

  const res = await fetch(`${API}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...mensaje }),
  });

  const json = (await res.json()) as { messages?: { id: string }[]; error?: { message: string } };
  if (!res.ok || !json.messages?.[0]) {
    throw new Error(`WhatsApp ${res.status}: ${json.error?.message ?? "respuesta inesperada"}`);
  }
  return { id: json.messages[0].id };
}

/** Verifica la firma X-Hub-Signature-256 que Meta envía en el webhook. */
export function firmaValida(cuerpo: string, firma: string | null, secreto: string): boolean {
  if (!firma?.startsWith("sha256=")) return false;
  const esperada = crypto.createHmac("sha256", secreto).update(cuerpo).digest("hex");
  const a = Buffer.from(firma.slice(7), "hex");
  const b = Buffer.from(esperada, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Payloads de los botones "Confirmo" / "No podré" de un recordatorio. */
export const payloadConfirmar = (asignacionId: string) => `confirmar:${asignacionId}`;
export const payloadCancelar = (asignacionId: string) => `cancelar:${asignacionId}`;
/** Payloads de los botones "Sí puedo" / "No puedo" al pedir ayuda para una misa. */
export const payloadAyudaSi = (misaId: string) => `ayuda_si:${misaId}`;
export const payloadAyudaNo = (misaId: string) => `ayuda_no:${misaId}`;

export type AccionBoton = "confirmar" | "cancelar" | "ayuda_si" | "ayuda_no";

/** Lee el payload de un botón. `id` es la asignación (confirmar/cancelar) o la misa (ayuda). */
export function leerPayload(payload: string): { accion: AccionBoton; id: string } | null {
  const m = /^(confirmar|cancelar|ayuda_si|ayuda_no):([0-9a-f-]{36})$/.exec(payload);
  return m ? { accion: m[1] as AccionBoton, id: m[2] } : null;
}
