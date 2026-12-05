"use client";

import { IconeEuro, IconeTrofeu } from "@/components/dashboard/metas/IconesMetas";
import { fmtPct, progresso, useCelebracao, useMontado } from "@/components/dashboard/metas/progresso";

const eur = (n: number) => `${Math.round(n).toLocaleString("pt-PT")} €`;

/** Indicador da faturação: valor recebido, meta do período (se houver), barra fina e percentagem. */
export default function IndicadorFaturacao({
  faturado,
  meta,
  fechado,
  periodo,
}: {
  faturado: number;
  /** null quando o período não tem meta de faturação (a semana nunca tem) */
  meta: number | null;
  fechado: number;
  periodo: string;
}) {
  const p = progresso(faturado, meta);
  const montado = useMontado(periodo);
  const celebrar = useCelebracao(p.atingido, `faturacao:${periodo}`);
  const fracao = p.definida ? Math.min(1, faturado / (meta as number)) : 0;

  return (
    <div className={`metas-interior flex h-full flex-col rounded-2xl p-3 sm:p-4 ${celebrar ? "metas-celebrar" : ""}`}>
      <p className="flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--m-texto2)" }}>
        <IconeEuro tamanho={15} className="shrink-0 text-[color:var(--m-azul-icone)]" />
        Faturação
      </p>
      <p className="mt-2 truncate text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl" style={{ color: "var(--m-texto)" }}>
        {eur(faturado)}
      </p>
      <p className="mt-0.5 text-xs" style={{ color: "var(--m-texto2)" }}>
        {p.definida ? `meta: ${eur(meta as number)}` : "sem meta neste período"}
      </p>
      <p className="mt-0.5 whitespace-nowrap text-xs" style={{ color: "var(--m-texto2)" }}>
        negócios fechados <b style={{ color: "var(--m-texto)" }}>{eur(fechado)}</b>
      </p>

      {p.definida && (
        <div className="mt-auto pt-3">
          <div className="h-1.5 overflow-hidden rounded-full" style={{ background: "var(--m-trilho)" }}>
            <div
              className="metas-transicao-barra h-full rounded-full"
              style={{ width: `${montado ? fracao * 100 : 0}%`, background: p.atingido ? "var(--m-verde)" : "var(--m-azul)" }}
            />
          </div>
          <p className="mt-2 flex items-center justify-end gap-1 text-sm font-semibold tabular-nums" style={{ color: p.atingido ? "var(--m-verde)" : "var(--m-texto2)" }}>
            {p.atingido && <IconeTrofeu tamanho={13} />}
            {fmtPct(p.pct as number)}
          </p>
        </div>
      )}
    </div>
  );
}
