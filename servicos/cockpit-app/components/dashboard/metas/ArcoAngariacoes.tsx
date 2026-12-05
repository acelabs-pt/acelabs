"use client";

import { IconeChave, IconeTrofeu } from "@/components/dashboard/metas/IconesMetas";
import { fmtMeta, fmtPct, progresso, useCelebracao, useMontado } from "@/components/dashboard/metas/progresso";

// Geometria do arco (unidades do viewBox). O número fica numa zona interior com folga do traço,
// medida para caber até 4 algarismos sem tocar na linha (ver comentário do tamanho da letra).
const L = 168;
const A = 96;
const CX = 84;
const CY = 88;
const R = 72;
const TRACO = 10;
const CAMINHO = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;

/** Indicador semicircular das angariações: arco que enche em azul (verde quando a meta é atingida). */
export default function ArcoAngariacoes({ feito, meta, periodo }: { feito: number; meta: number | null; periodo: string }) {
  const p = progresso(feito, meta);
  const montado = useMontado(periodo);
  const celebrar = useCelebracao(p.atingido, `angariacoes:${periodo}`);
  const fracao = p.definida ? Math.min(1, feito / (meta as number)) : 0;
  const cor = p.atingido ? "var(--m-verde)" : "var(--m-azul)";
  const digitos = String(feito).length;

  return (
    <div className={`metas-interior flex h-full flex-col rounded-2xl p-3 sm:p-4 ${celebrar ? "metas-celebrar" : ""}`}>
      <p className="flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--m-texto2)" }}>
        <IconeChave tamanho={15} className="shrink-0 text-[color:var(--m-azul-icone)]" />
        Angariações
      </p>

      <div className="relative mx-auto mt-2 w-full max-w-[168px]" style={{ aspectRatio: `${L} / ${A}`, containerType: "inline-size" }}>
        <svg viewBox={`0 0 ${L} ${A}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d={CAMINHO} fill="none" strokeWidth={TRACO} strokeLinecap="round" style={{ stroke: "var(--m-trilho)" }} />
          {/* a 0% não se desenha nada por cima: o arco fica todo cinzento */}
          {fracao > 0 && (
            <path
              d={CAMINHO}
              fill="none"
              strokeWidth={TRACO}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="100 100"
              strokeDashoffset={montado ? 100 - fracao * 100 : 100}
              className="metas-transicao-arco"
              style={{ stroke: cor }}
            />
          )}
        </svg>
        {/* Zona do número: começa a 42% da altura (bem abaixo do traço) e tem no máximo 56% da largura;
            a letra é proporcional à largura do arco (cqw), mais pequena com 4 ou mais algarismos. */}
        <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: "42%" }}>
          <span
            className="font-semibold leading-none tabular-nums tracking-tight"
            style={{ fontSize: digitos >= 4 ? "12.5cqw" : "17cqw", color: "var(--m-texto)", maxWidth: "56%" }}
          >
            {feito}
          </span>
          <span className="mt-[1.5cqw] whitespace-nowrap leading-none" style={{ fontSize: "clamp(10px, 6.5cqw, 12px)", color: "var(--m-texto2)" }}>
            {p.definida ? `de ${fmtMeta(meta as number)}` : "sem meta"}
          </span>
        </div>
      </div>

      <p className="mt-auto flex items-center justify-center gap-1 pt-2 text-sm font-semibold tabular-nums" style={{ color: p.atingido ? "var(--m-verde)" : "var(--m-texto2)" }}>
        {p.atingido && <IconeTrofeu tamanho={13} />}
        {p.pct != null ? fmtPct(p.pct) : <span className="font-normal">Objetivo por definir</span>}
      </p>
    </div>
  );
}
