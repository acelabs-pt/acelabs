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
};

/** Os passos que se marcam à mão (o das metas conclui-se sozinho quando os quatro valores estão preenchidos). */
export const PASSOS_MANUAIS = ["minuta", "compradores", "proprietarios", "angariacoes"] as const;
export type PassoManual = (typeof PASSOS_MANUAIS)[number];

export const TOTAL_PASSOS = 5;

export function metasCompletas(a: Arranque | null | undefined): boolean {
  return !!a && a.meta_angariacoes !== null && a.reunioes_por_angariacao !== null && a.valor_medio_venda !== null && a.visitas_por_transacao !== null;
}

/** Quantos dos 5 passos estão feitos. */
export function passosFeitos(a: Arranque | null | undefined): number {
  if (!a) return 0;
  return PASSOS_MANUAIS.filter((p) => a[p]).length + (metasCompletas(a) ? 1 : 0);
}
