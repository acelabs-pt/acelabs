// Arranque de um cliente: o passo a passo do que é preciso tratar depois de fechar um agente.

export type Arranque = {
  entidade_id: string;
  minuta: boolean;
  compradores: boolean;
  proprietarios: boolean;
  angariacoes: boolean;
  meta_angariacoes: number | null;
  reunioes_por_angariacao: number | null;
  valor_medio_venda: number | null; // cêntimos
  visitas_por_transacao: number | null;
  inicio_uso: string | null; // dia 1 do mês em que começa a usar a aplicação (AAAA-MM-DD)
  meta_faturacao: number | null; // o que quer faturar até ao fim do ano, em cêntimos
};

/** Os passos que se marcam à mão (o das metas conclui-se sozinho quando os quatro valores estão preenchidos). */
export const PASSOS_MANUAIS = ["minuta", "compradores", "proprietarios", "angariacoes"] as const;
export type PassoManual = (typeof PASSOS_MANUAIS)[number];

export const TOTAL_PASSOS = 5;

export function metasCompletas(a: Arranque | null | undefined): boolean {
  return !!a && a.meta_angariacoes !== null && a.reunioes_por_angariacao !== null && a.valor_medio_venda !== null && a.visitas_por_transacao !== null && a.inicio_uso !== null && a.meta_faturacao !== null;
}

/** Quantos dos 5 passos estão feitos. */
export function passosFeitos(a: Arranque | null | undefined): number {
  if (!a) return 0;
  return PASSOS_MANUAIS.filter((p) => a[p]).length + (metasCompletas(a) ? 1 : 0);
}

/** Meses em que usa a aplicação até dezembro, contando o mês de início (começa em junho: 7). */
export function mesesDeUso(inicio: string | null | undefined): number | null {
  const m = inicio ? Number(inicio.slice(5, 7)) : NaN;
  return Number.isInteger(m) && m >= 1 && m <= 12 ? 13 - m : null;
}

/** As metas do ano divididas só pelos meses de uso (não por 12). Cada valor é null enquanto faltar o que o calcula. */
export function metasPorMes(a: Arranque | null | undefined) {
  const meses = mesesDeUso(a?.inicio_uso);
  const por = (v: number | null | undefined) => (meses && v !== null && v !== undefined ? v / meses : null);
  const faturacaoMes = por(a?.meta_faturacao);
  const angariacoesMes = por(a?.meta_angariacoes);
  // Assume a faturação e o valor médio de venda na mesma base: vendas por mês = faturação por mês / valor médio de venda.
  const vendasMes = faturacaoMes !== null && a?.valor_medio_venda ? faturacaoMes / a.valor_medio_venda : null;
  return {
    meses,
    faturacaoMes, // cêntimos
    angariacoesMes,
    reunioesMes: angariacoesMes !== null && a?.reunioes_por_angariacao != null ? angariacoesMes * a.reunioes_por_angariacao : null,
    vendasMes,
    visitasMes: vendasMes !== null && a?.visitas_por_transacao != null ? vendasMes * a.visitas_por_transacao : null,
  };
}
