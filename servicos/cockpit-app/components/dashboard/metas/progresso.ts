"use client";

import { useEffect, useRef, useState } from "react";

// Contas de apresentação das Metas (não mexem nos cálculos das metas: recebem o feito e a meta do período já calculados).
export type Progresso = {
  feito: number;
  meta: number | null;
  /** há meta (maior que zero) para o período */
  definida: boolean;
  /** percentagem real (pode passar de 100); null sem meta */
  pct: number | null;
  atingido: boolean;
  /** atividades inteiras que faltam para chegar à meta real (meta 1,3 com 1 feita: falta 1) */
  faltam: number;
  /** símbolos da meta: a meta arredondada para cima (1,3 dá 2) */
  simbolosMeta: number;
  /** símbolos a desenhar: os da meta, mais os verdes extra quando a meta é ultrapassada */
  total: number;
};

const EPS = 1e-9;

export function progresso(feito: number, meta: number | null): Progresso {
  const definida = meta != null && meta > 0;
  if (!definida) return { feito, meta, definida, pct: null, atingido: false, faltam: 0, simbolosMeta: 0, total: Math.max(0, Math.floor(feito)) };
  const m = meta as number;
  const atingido = feito >= m - EPS;
  const simbolosMeta = Math.ceil(m - EPS);
  return {
    feito,
    meta: m,
    definida,
    pct: Math.round((feito / m) * 100),
    atingido,
    faltam: atingido ? 0 : Math.ceil(m - feito - EPS),
    simbolosMeta,
    total: Math.max(simbolosMeta, Math.floor(feito)),
  };
}

/** Falso no primeiro fotograma e verdadeiro a seguir (e outra vez a cada mudança da chave), para as transições de enchimento se verem. */
export function useMontado(chave: unknown): boolean {
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    setMontado(false);
    let id2 = 0;
    const id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => setMontado(true));
    });
    return () => {
      cancelAnimationFrame(id1);
      cancelAnimationFrame(id2);
    };
  }, [chave]);
  return montado;
}

/**
 * Verdadeiro durante ~0,9 s só no momento em que a meta passa a atingida (com o cartão aberto, no mesmo período).
 * Ao abrir o Dashboard com a meta já cumprida, ou ao mudar de período, não celebra.
 */
export function useCelebracao(atingido: boolean, chave: string): boolean {
  const anteriores = useRef<Record<string, boolean>>({});
  const [celebrar, setCelebrar] = useState(false);
  useEffect(() => {
    const antes = anteriores.current[chave];
    anteriores.current[chave] = atingido;
    if (antes === false && atingido) {
      setCelebrar(true);
      const t = setTimeout(() => setCelebrar(false), 900);
      return () => clearTimeout(t);
    }
  }, [atingido, chave]);
  return celebrar;
}

export const fmtPct = (pct: number) => `${pct.toLocaleString("pt-PT")}%`;

/** Meta com o valor decimal real: uma casa quando chega, duas quando uma esconderia a fração (3,04 e não "3"). */
export function fmtMeta(n: number): string {
  if (Number.isInteger(n)) return String(n);
  const uma = n.toLocaleString("pt-PT", { maximumFractionDigits: 1 });
  return Number.isInteger(Number(uma.replace(",", "."))) ? n.toLocaleString("pt-PT", { maximumFractionDigits: 2 }) : uma;
}
