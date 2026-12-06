"use client";

import { useActionState } from "react";
import { MESES, TIPOS_INTEGRANTE, mostrarCelular, type Integrante } from "@/lib/integrantes";
import { guardarIntegrante, type EstadoFormulario } from "./acciones";

function ErrorCampo({ texto }: { texto?: string }) {
  return texto ? <span className="error-campo">{texto}</span> : null;
}

export function FormularioIntegrante({ integrante }: { integrante?: Integrante }) {
  const [estado, accion, guardando] = useActionState<EstadoFormulario, FormData>(guardarIntegrante, {});
  const e = estado.errores ?? {};
  const i = integrante;

  return (
    <form action={accion} className="formulario">
      {i && <input type="hidden" name="id" value={i.id} />}

      <label>
        Nombre completo *
        <input name="nombre" defaultValue={i?.nombre} required autoComplete="off" />
        <ErrorCampo texto={e.nombre} />
      </label>

      <label>
        ¿Cómo le dicen? *
        <input name="apodo" defaultValue={i?.apodo ?? ""} placeholder="Por ejemplo: Mary" maxLength={40} required autoComplete="off" />
        <small>Así lo saludaremos en los mensajes de WhatsApp.</small>
        <ErrorCampo texto={e.apodo} />
      </label>

      <label>
        Celular de WhatsApp *
        <input name="celular" type="tel" inputMode="tel" placeholder="656 123 4567"
          defaultValue={i ? mostrarCelular(i.celular) : ""} required />
        <small>10 dígitos. La app agrega el +52 sola. Para otro país, empieza con +.</small>
        <ErrorCampo texto={e.celular} />
      </label>

      <label>
        Tipo *
        <select name="tipo" defaultValue={i?.tipo ?? ""} required>
          <option value="" disabled>Elige una opción</option>
          {TIPOS_INTEGRANTE.map((t) => (
            <option key={t.valor} value={t.valor}>{t.nombre}{t.opcional ? " (si lo hay)" : ""}</option>
          ))}
        </select>
        <ErrorCampo texto={e.tipo} />
      </label>

      <fieldset>
        <legend>Cumpleaños *</legend>
        <div className="fila">
          <label>
            Día
            <input name="cumple_dia" type="number" min={1} max={31} defaultValue={i?.cumple_dia} required style={{ width: "5rem" }} />
          </label>
          <label>
            Mes
            <select name="cumple_mes" defaultValue={i?.cumple_mes ?? ""} required>
              <option value="" disabled>Mes</option>
              {MESES.map((m, n) => <option key={m} value={n + 1}>{m}</option>)}
            </select>
          </label>
          <label>
            Año (opcional)
            <input name="cumple_anio" type="number" min={1900} defaultValue={i?.cumple_anio ?? ""} style={{ width: "6rem" }} />
          </label>
        </div>
        <ErrorCampo texto={e.cumple_dia ?? e.cumple_mes ?? e.cumple_anio} />
      </fieldset>

      <label className="casilla">
        <input type="checkbox" name="activo" defaultChecked={i?.activo ?? true} />
        Activo (desmárcalo si deja de participar por un tiempo)
      </label>

      <label className="casilla">
        <input type="checkbox" name="acepta_mensajes" defaultChecked={i?.acepta_mensajes ?? false} />
        Acepta recibir mensajes por WhatsApp (Meta exige su permiso)
      </label>

      {estado.error && <p role="alert" className="aviso-error">{estado.error}</p>}

      <div className="fila">
        <button type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        <a href="/admin/personas">Cancelar</a>
      </div>
    </form>
  );
}
