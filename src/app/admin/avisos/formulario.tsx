"use client";

import { useActionState, useState } from "react";
import { TIPOS_INTEGRANTE } from "@/lib/integrantes";
import {
  MAX_TEXTO, MAX_TITULO, TIPOS_POR_DEFECTO, avisoEnSilencio, leerFechaLocal, vistaPrevia, type Aviso,
} from "@/lib/avisos";
import { guardarAviso, type EstadoFormularioAviso } from "./acciones";

function ErrorCampo({ texto }: { texto?: string }) {
  return texto ? <span className="error-campo">{texto}</span> : null;
}

interface Props {
  aviso?: Aviso;
  /** Cuántas personas activas que aceptan mensajes hay de cada tipo. */
  conteo: Record<string, number>;
  /** Valor inicial del campo de fecha (hora de Juárez), p. ej. "2026-12-12T18:00". */
  fechaInicial: string;
  minimo: string;
  /** Texto propuesto para un aviso nuevo (p. ej. cambio de horario). */
  tituloInicial?: string;
  textoInicial?: string;
}

export function FormularioAviso({ aviso, conteo, fechaInicial, minimo, tituloInicial, textoInicial }: Props) {
  const [estado, accion, guardando] = useActionState<EstadoFormularioAviso, FormData>(guardarAviso, {});
  const e = estado.errores ?? {};
  const [titulo, setTitulo] = useState(aviso?.titulo ?? tituloInicial ?? "");
  const [texto, setTexto] = useState(aviso?.texto ?? textoInicial ?? "");
  const [tipos, setTipos] = useState<string[]>(aviso?.tipos ?? TIPOS_POR_DEFECTO);
  const [cuando, setCuando] = useState(aviso ? "programar" : "ahora");
  const [fecha, setFecha] = useState(fechaInicial);

  const total = tipos.reduce((suma, t) => suma + (conteo[t] ?? 0), 0);
  const instante = cuando === "programar" ? leerFechaLocal(fecha) : null;
  const silencio = instante ? avisoEnSilencio(instante) : false;

  const alternar = (valor: string) =>
    setTipos((lista) => (lista.includes(valor) ? lista.filter((t) => t !== valor) : [...lista, valor]));

  return (
    <form action={accion} className="formulario">
      {aviso && <input type="hidden" name="id" value={aviso.id} />}

      <label>
        Título *
        <input name="titulo" value={titulo} onChange={(ev) => setTitulo(ev.target.value)} maxLength={MAX_TITULO}
          placeholder="Por ejemplo: Ensayo de Navidad" required autoComplete="off" />
        <ErrorCampo texto={e.titulo} />
      </label>

      <label>
        Aviso *
        <textarea name="texto" value={texto} onChange={(ev) => setTexto(ev.target.value)} rows={6} maxLength={MAX_TEXTO} required />
        <small>{texto.length} de {MAX_TEXTO} letras. En WhatsApp los renglones se separan con «·».</small>
        <ErrorCampo texto={e.texto} />
      </label>

      <fieldset>
        <legend>¿A quién le llega? *</legend>
        <div className="lista-casillas">
          {TIPOS_INTEGRANTE.map((t) => (
            <label key={t.valor} className="casilla">
              <input type="checkbox" name="tipos" value={t.valor} checked={tipos.includes(t.valor)} onChange={() => alternar(t.valor)} />
              {t.nombre} <span className="apodo">({conteo[t.valor] ?? 0})</span>
            </label>
          ))}
        </div>
        <small>
          Le llegará a <strong>{total} {total === 1 ? "persona" : "personas"}</strong>: solo integrantes activos
          que aceptaron mensajes de WhatsApp.
        </small>
        <ErrorCampo texto={e.tipos} />
      </fieldset>

      <fieldset>
        <legend>¿Cuándo se envía? *</legend>
        <label className="casilla">
          <input type="radio" name="cuando" value="ahora" checked={cuando === "ahora"} onChange={() => setCuando("ahora")} />
          En cuanto se guarde
        </label>
        <label className="casilla">
          <input type="radio" name="cuando" value="programar" checked={cuando === "programar"} onChange={() => setCuando("programar")} />
          Programar día y hora
        </label>
        {cuando === "programar" && (
          <input type="datetime-local" name="programado_para" value={fecha} min={minimo}
            onChange={(ev) => setFecha(ev.target.value)} aria-label="Día y hora de envío" required />
        )}
        {silencio && (
          <small className="error-campo">
            Esa hora cae en el horario de silencio (10 p. m. a 7 a. m.). El aviso saldrá a las 7:00 a. m.
          </small>
        )}
        <ErrorCampo texto={e.programado_para} />
      </fieldset>

      <div>
        <strong>Así se verá en WhatsApp</strong> <small>(con el apodo de cada persona)</small>
        <div className="vista-whatsapp">
          {vistaPrevia("Mary", titulo, texto).split(/(\*[^*\n]+\*)/).map((parte, n) =>
            /^\*[^*]+\*$/.test(parte) ? <strong key={n}>{parte.slice(1, -1)}</strong> : parte,
          )}
        </div>
      </div>

      {estado.error && <p role="alert" className="aviso-error">{estado.error}</p>}

      <div className="fila">
        <button type="submit" disabled={guardando}>{guardando ? "Guardando…" : "Guardar aviso"}</button>
        <a href="/admin/avisos">Cancelar</a>
      </div>
    </form>
  );
}
