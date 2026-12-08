"use client";

import { useState } from "react";
import { botaoSecundario } from "./ui";

/** Copia um texto para a área de transferência (para colar numa mensagem); sem acesso, mostra-o para copiar à mão. */
export function CopiarTexto({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  const [ver, setVer] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setVer(true);
    }
  }

  return (
    <div className={ver ? "w-full space-y-2" : undefined}>
      <button type="button" onClick={copiar} className={botaoSecundario}>
        {copiado ? "Copiado" : rotulo}
      </button>
      {ver && <textarea readOnly value={texto} onFocus={(e) => e.currentTarget.select()} aria-label={rotulo} className="h-48 w-full rounded-xl border border-linha bg-white p-3 text-sm text-tinta" />}
    </div>
  );
}
