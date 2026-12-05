"use client";

import { useEffect, useState } from "react";

/** Barra de progresso geral do plano (verde, como as conquistas) e as três contagens: concluídas, em atraso e pendentes. */
export default function ResumoExecucao({ feitas, atraso, planeadas, total }: { feitas: number; atraso: number; planeadas: number; total: number }) {
  const fracao = total > 0 ? feitas / total : 0;
  // enche a partir de zero ao aparecer
  const [mostrada, setMostrada] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMostrada(fracao));
    return () => cancelAnimationFrame(id);
  }, [fracao]);

  const itens = [
    { n: feitas, rotulo: feitas === 1 ? "Concluída" : "Concluídas", cor: "var(--p-verde)" },
    { n: atraso, rotulo: "Em atraso", cor: "var(--p-laranja)" },
    { n: planeadas, rotulo: planeadas === 1 ? "Pendente" : "Pendentes", cor: "var(--p-texto2)" },
  ];

  return (
    <div className="space-y-3">
      <div
        className="h-1.5 overflow-hidden rounded-full"
        style={{ background: "var(--p-trilho)" }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={feitas}
        aria-label="Progresso do plano"
      >
        <div className="plano-transicao-barra h-full rounded-full" style={{ width: `${mostrada * 100}%`, background: "var(--p-verde)" }} />
      </div>
      <div className="grid grid-cols-3">
        {itens.map((x, i) => (
          <div key={x.rotulo} className={`px-1 text-center ${i > 0 ? "border-l" : ""}`} style={{ borderColor: "var(--p-linha)" }}>
            <p className="text-2xl font-semibold tabular-nums leading-none" style={{ color: x.cor }}>
              {x.n}
            </p>
            <p className="mt-1 text-xs" style={{ color: "var(--p-texto2)" }}>
              {x.rotulo}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
