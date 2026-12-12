"use client";

import { useActionState, useState } from "react";
import { MESES, TIPOS_INTEGRANTE, mostrarCelular, type Integrante } from "@/lib/integrantes";
import { guardarIntegrante, type EstadoFormulario } from "./acciones";

function ErrorCampo({ texto }: { texto?: string }) {
  return texto ? <span className="error-campo">{texto}</span> : null;
}

export interface OpcionHorario { id: string; nombre: string }

export function FormularioIntegrante({ integrante, horarios }: { integrante?: Integrante; horarios: OpcionHorario[] }) {
  const [estado, accion, guardando] = useActionState<EstadoFormulario, FormData>(guardarIntegrante, {});
  const e = estado.errores ?? {};
  const i = integrante;
  const [tipo, setTipo] = useState<string>(i?.tipo ?? "");
  const misaFija = tipo === "lector_misa_fija";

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
        <small>Así lo saludaremos en WhatsApp y así aparece en el calendario. No se puede repetir.</small>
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
        <select name="tipo" value={tipo} onChange={(ev) => setTipo(ev.target.value)} required>
          <option value="" disabled>Elige una opción</option>
          {TIPOS_INTEGRANTE.map((t) => (
            <option key={t.valor} value={t.valor}>{t.nombre}{t.opcional ? " (si lo hay)" : ""}</option>
          ))}
        </select>
        <ErrorCampo texto={e.tipo} />
      </label>

      {misaFija && (
        <fieldset>
          <legend>Misa fija *</legend>
          <label>
            Siempre lee en
            <select name="misa_fija_horario_id" defaultValue={i?.misa_fija_horario_id ?? ""} required>
              <option value="" disabled>Elige la misa</option>
              {horarios.map((h) => <option key={h.id} value={h.id}>{h.nombre}</option>)}
            </select>
            <small>La app lo asigna solo a esa misa cada semana, también en celebraciones especiales. No aparece para otras misas.</small>
            <ErrorCampo texto={e.misa_fija_horario_id} />
          </label>
          {horarios.length === 0 && <p className="aviso-error">Primero agrega el horario en Horarios de misa.</p>}
          <label className="casilla">
            <input type="checkbox" name="lee_entre_semana" defaultChecked={i?.lee_entre_semana ?? false} />
            También lee entre semana (se le pedirá disponibilidad solo de los días entre semana)
          </label>
        </fieldset>
      )}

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

      <label className="casilla">
        <input type="checkbox" name="recibe_avisos" key={misaFija ? "fija" : "otro"}
          defaultChecked={i ? i.recibe_avisos : !misaFija} />
        Recibe los avisos generales del ministerio (sus recordatorios le llegan de todos modos)
      </label>

      {estado.error && <p role="alert" className="aviso-error">{estado.error}</p>}

      <div className="fila">
        <button type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        <a href="/admin/personas">Cancelar</a>
      </div>
    </form>
  );
}
