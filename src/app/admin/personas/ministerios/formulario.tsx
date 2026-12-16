"use client";

import { useActionState } from "react";
import { mostrarCelular } from "@/lib/integrantes";
import type { MinisterioApoyo } from "@/lib/ministerios";
import { guardarMinisterio, type EstadoMinisterio } from "./acciones";

function ErrorCampo({ texto }: { texto?: string }) {
  return texto ? <span className="error-campo">{texto}</span> : null;
}

export function FormularioMinisterio({ ministerio: m }: { ministerio?: MinisterioApoyo }) {
  const [estado, accion, guardando] = useActionState<EstadoMinisterio, FormData>(guardarMinisterio, {});
  const e = estado.errores ?? {};
  return (
    <form action={accion} className="formulario">
      {m && <input type="hidden" name="id" value={m.id} />}
      <label>
        Nombre del grupo *
        <input name="nombre" defaultValue={m?.nombre} placeholder="Por ejemplo: Pastoral Juvenil" maxLength={60} required autoComplete="off" />
        <small>Así aparece en el calendario y en el rol impreso.</small>
        <ErrorCampo texto={e.nombre} />
      </label>
      <label>
        Responsable
        <input name="responsable" defaultValue={m?.responsable ?? ""} placeholder="Nombre de quien coordina el grupo" maxLength={80} autoComplete="off" />
        <small>Es quien decide qué jóvenes o integrantes del grupo leen.</small>
        <ErrorCampo texto={e.responsable} />
      </label>
      <label>
        Celular del responsable
        <input name="celular" type="tel" inputMode="tel" placeholder="656 123 4567"
          defaultValue={m?.celular ? mostrarCelular(m.celular) : ""} autoComplete="off" />
        <small>Puede ser el mismo celular de un integrante del ministerio.</small>
        <ErrorCampo texto={e.celular} />
      </label>
      <label className="casilla">
        <input type="checkbox" name="acepta_mensajes" defaultChecked={m?.acepta_mensajes ?? false} />
        El responsable acepta recibir mensajes por WhatsApp
      </label>
      <label className="casilla">
        <input type="checkbox" name="activo" defaultChecked={m?.activo ?? true} />
        Activo
      </label>
      {estado.error && <p role="alert" className="aviso-error">{estado.error}</p>}
      <div className="fila">
        <button type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        <a href="/admin/personas#ministerios">Cancelar</a>
      </div>
    </form>
  );
}
