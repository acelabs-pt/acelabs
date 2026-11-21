"use client";

import { useState } from "react";

/** Copia um texto (mensagem pronta para um lead). Sem acesso à área de transferência, mostra o texto selecionado. */
export default function Copiar({ texto, rotulo = "Copiar", className }: { texto: string; rotulo?: string; className?: string }) {
  const [estado, setEstado] = useState<"" | "ok" | "ver">("");
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(texto);
            setEstado("ok");
            setTimeout(() => setEstado(""), 2500);
          } catch {
            setEstado("ver");
          }
        }}
        className={className ?? "inline-flex min-h-[40px] items-center rounded-full border border-linha bg-white px-4 text-sm font-semibold text-tinta hover:bg-black/5"}
      >
        {estado === "ok" ? "Copiado" : rotulo}
      </button>
      {estado === "ver" && (
        <textarea readOnly value={texto} onFocus={(e) => e.currentTarget.select()} aria-label="Texto para copiar" className="mt-2 h-40 w-full rounded-xl border border-linha bg-white p-3 text-sm text-tinta" />
      )}
    </>
  );
}
