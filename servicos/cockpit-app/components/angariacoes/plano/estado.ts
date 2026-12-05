import { blocoAtual, blocoDeDia, emAtraso, type Acao, type Angariacao } from "@/lib/angariacao";

// Estado de apresentação de uma ação do plano. As três categorias excluem-se: uma ação feita nunca está em atraso,
// e "planeada" é tudo o que não está feito nem em atraso (a regra do atraso é a de sempre, emAtraso).
export type EstadoAcao = "feita" | "atraso" | "planeada";

export function estadoAcao(ang: Pick<Angariacao, "inicio">, a: Acao, hoje = new Date()): EstadoAcao {
  if (a.feita) return "feita";
  return emAtraso(ang, a, hoje) ? "atraso" : "planeada";
}

export function resumoExecucao(ang: Pick<Angariacao, "inicio">, acoes: Acao[], hoje = new Date()) {
  let feitas = 0;
  let atraso = 0;
  let planeadas = 0;
  for (const a of acoes) {
    const e = estadoAcao(ang, a, hoje);
    if (e === "feita") feitas++;
    else if (e === "atraso") atraso++;
    else planeadas++;
  }
  return { feitas, atraso, planeadas, total: acoes.length };
}

const porDia = (x: Acao, y: Acao) => x.dia - y.dia;

/**
 * Próximas ações: as em atraso (das mais antigas para as mais recentes), as por fazer do bloco atual e,
 * só quando não há nada em atraso, as próximas planeadas dos blocos seguintes.
 */
export function proximasAcoes(ang: Pick<Angariacao, "inicio" | "duracao_dias">, acoes: Acao[], hoje = new Date()): Acao[] {
  const atual = blocoAtual(ang.inicio, ang.duracao_dias);
  const atrasadas = acoes.filter((a) => estadoAcao(ang, a, hoje) === "atraso").sort(porDia);
  const planeadas = acoes.filter((a) => estadoAcao(ang, a, hoje) === "planeada").sort(porDia);
  const doBloco = atual == null ? [] : planeadas.filter((a) => blocoDeDia(a.dia) === atual);
  const seguintes = atrasadas.length > 0 ? [] : planeadas.filter((a) => (atual == null ? true : blocoDeDia(a.dia) > atual));
  return [...atrasadas, ...doBloco, ...seguintes];
}
