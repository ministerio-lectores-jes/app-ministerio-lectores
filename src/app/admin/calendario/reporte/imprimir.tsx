"use client";

import { Printer } from "lucide-react";

export function BotonImprimir() {
  return (
    <button type="button" className="grande" onClick={() => window.print()}>
      <Printer size={20} strokeWidth={1.75} aria-hidden /> Imprimir o guardar en PDF
    </button>
  );
}
