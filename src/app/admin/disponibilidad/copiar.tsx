"use client";

import { useState } from "react";

export function BotonCopiar({ texto, etiqueta = "Copiar enlace" }: { texto: string; etiqueta?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button type="button" className="secundario" onClick={async () => {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    }}>
      {copiado ? "¡Copiado!" : etiqueta}
    </button>
  );
}
