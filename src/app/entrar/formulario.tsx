"use client";

import { useActionState } from "react";
import { enviarEnlace, type EstadoEntrar } from "./acciones";

export function FormularioEntrar() {
  const [estado, accion, enviando] = useActionState<EstadoEntrar, FormData>(enviarEnlace, {});
  return (
    <form action={accion} className="formulario">
      <label>
        Correo
        <input type="email" name="correo" required autoComplete="email" />
      </label>
      <button type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Enviarme el enlace"}</button>
      {estado.mensaje && <p role="status" className="aviso-ok">{estado.mensaje}</p>}
      {estado.error && <p role="alert" className="aviso-error">{estado.error}</p>}
    </form>
  );
}
