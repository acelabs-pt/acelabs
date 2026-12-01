import { sbBrowser } from "@/lib/supabase-browser";
import { horaDistribuida, inicioDoDia, somarDias } from "@/lib/datas";
import { distribuirHoras } from "@/lib/horas";

export type Angariacao = {
  id: string;
  proprietario_id: string | null;
  titulo: string;
  referencia: string | null;
  duracao_dias: 120 | 180;
  regime: "exclusivo" | "nao_exclusivo" | null;
  inicio: string; // YYYY-MM-DD
  vendido_em: string | null;
  valor_negocio: number | null;
  comissao_valor: number | null;
  comissao_recebida: boolean;
  comissao_recebida_em: string | null;
  tipo_imovel: string | null;
  tipologia: string | null;
  distrito: string | null;
  concelho: string | null;
  freguesia: string | null;
  valor: number | null;
  proprietarios: {
    id?: string;
    tipo_imovel?: string | null;
    tipologia?: string | null;
    distrito?: string | null;
    concelho?: string | null;
    freguesia?: string | null;
    valor?: number | null;
    contactos: { nome: string; telemovel?: string | null };
  } | null;
};

export type Acao = {
  id: string;
  angariacao_id: string;
  nome: string;
  dia: number; // 0..duracao; o bloco de 10 dias é floor(dia / 10) + 1
  follow_up: boolean;
  feita: boolean;
  feita_em: string | null;
  feedback: string | null;
};

export const NOME_FOLLOW_UP = "Follow up";
export const DIAS_POR_BLOCO = 10;

/**
 * Ações do desenho "Gestor de Angariações". Cada número é o bloco de 10 dias (1 a 18)
 * onde o desenho coloca a checkbox da ação (medido sobre a imagem do desenho).
 */
export const ACOES_PADRAO: { nome: string; blocos: number[] }[] = [
  { nome: "Fotografias/Vídeo", blocos: [1] },
  { nome: "Placa de Venda", blocos: [1] },
  { nome: "Inserção Portais/Site", blocos: [1, 2, 3] },
  { nome: "Propostas Múltiplas", blocos: [1, 2, 4, 5, 9, 10, 15, 16] },
  { nome: "Distribuição Flyers", blocos: [2, 8, 14] },
  { nome: "Newsletter Base de Dados", blocos: [2, 6, 9, 12, 16] },
  { nome: "Campanha Social Media", blocos: [2, 5, 8, 11, 14, 17] },
  { nome: "Campanha META", blocos: [2, 5, 12, 16] },
  { nome: "Newsletter Agências", blocos: [2, 6, 9, 12, 16] },
  { nome: "Open House", blocos: [2, 9] },
  { nome: "Refresh do Anúncio", blocos: [3, 6, 9, 12, 15, 17] },
  { nome: "Parceria negócios na zona", blocos: [2, 8, 14] },
];

// Bandeiras vermelhas (follow ups ao proprietário) do desenho: a meio destes blocos.
export const FOLLOW_UP_BLOCOS = [2, 3, 5, 6, 8, 9, 10, 12, 14, 15, 16, 17];

export const blocoDeDia = (dia: number) => Math.floor(dia / DIAS_POR_BLOCO) + 1;
export const diaInicioBloco = (bloco: number) => (bloco - 1) * DIAS_POR_BLOCO;
const diaMeioBloco = (bloco: number) => diaInicioBloco(bloco) + 5;
export const diaPadraoDoBloco = (bloco: number, followUp: boolean) =>
  followUp ? diaMeioBloco(bloco) : diaInicioBloco(bloco);

export const nBlocos = (duracao: number) => duracao / DIAS_POR_BLOCO;

export function dataLocal(iso: string): Date {
  return new Date(iso + "T00:00:00");
}

// Data de calendário de um dia do contrato (dia 0 = início do contrato)
export function dataDoDia(inicio: string, dia: number): Date {
  return somarDias(dataLocal(inicio), dia);
}

// Dia do contrato em que estamos hoje (1 = primeiro dia)
export function diaDeHoje(inicio: string): number {
  return Math.round((inicioDoDia(new Date()).getTime() - dataLocal(inicio).getTime()) / 86400000) + 1;
}

export function blocoAtual(inicio: string, duracao: number): number | null {
  const d = diaDeHoje(inicio);
  if (d < 1 || d > duracao) return null;
  return Math.ceil(d / DIAS_POR_BLOCO);
}

/** O bloco de 10 dias da ação já terminou e a ação não está feita. */
export function emAtraso(ang: Pick<Angariacao, "inicio">, a: Acao, hoje = new Date()): boolean {
  return !a.feita && dataDoDia(ang.inicio, blocoDeDia(a.dia) * DIAS_POR_BLOCO) < hoje;
}

// Frequência dos follow ups ao proprietário (R5): como no desenho (a meio de certos blocos de 10 dias) ou fixa,
// sempre no mesmo dia da semana. "Mensal" são 4 semanas, para manter o dia da semana.
export type FrequenciaFollowUp = "desenho" | "semanal" | "quinzenal" | "mensal";
export const FREQUENCIAS_FOLLOW_UP: [FrequenciaFollowUp, string][] = [
  ["desenho", "Como no plano"],
  ["semanal", "Semanal"],
  ["quinzenal", "Quinzenal"],
  ["mensal", "Mensal"],
];
export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export type OpcaoFollowUp = { frequencia: FrequenciaFollowUp; diaSemana: number };

/** Dias do contrato (0 = início) dos follow ups, a partir do dia `desde`. */
export function diasDeFollowUp(inicio: string, duracao: number, op: OpcaoFollowUp, desde = 0): number[] {
  if (op.frequencia === "desenho") return FOLLOW_UP_BLOCOS.filter((b) => b <= nBlocos(duracao)).map(diaMeioBloco).filter((d) => d >= desde);
  const passo = op.frequencia === "semanal" ? 7 : op.frequencia === "quinzenal" ? 14 : 28;
  // o primeiro cai na última semana do primeiro intervalo (semanal: na 1.ª semana; mensal: na 4.ª), no dia escolhido
  let d = desde + passo - 6;
  while (dataDoDia(inicio, d).getDay() !== op.diaSemana) d++;
  const out: number[] = [];
  for (; d < duracao; d += passo) out.push(d);
  return out;
}

type Linha = { nome: string; dia: number; follow_up: boolean };

export type AcaoExtra = { nome: string; bloco: number };

export function linhasDoPlano(
  nomes: string[],
  incluirFollowUps: boolean,
  duracao: number,
  extras: AcaoExtra[] = [],
  followUp?: OpcaoFollowUp & { inicio: string }
): Linha[] {
  const max = nBlocos(duracao);
  const linhas: Linha[] = [];
  for (const a of ACOES_PADRAO) {
    if (!nomes.includes(a.nome)) continue;
    for (const b of a.blocos) if (b <= max) linhas.push({ nome: a.nome, dia: diaInicioBloco(b), follow_up: false });
  }
  if (incluirFollowUps) {
    const dias = followUp ? diasDeFollowUp(followUp.inicio, duracao, followUp) : FOLLOW_UP_BLOCOS.filter((b) => b <= max).map(diaMeioBloco);
    for (const dia of dias) linhas.push({ nome: NOME_FOLLOW_UP, dia, follow_up: true });
  }
  // ações acrescentadas pelo consultor antes de criar o plano
  for (const e of extras) if (e.bloco <= max) linhas.push({ nome: e.nome, dia: diaInicioBloco(e.bloco), follow_up: false });
  return linhas;
}

// `quando` vem de distribuirHoras (sem colisões); sem ele usa uma hora estável calculada só pela chave.
export function tarefaDaAcao(a: Acao, ang: Pick<Angariacao, "inicio" | "titulo">, quando: Date = horaDistribuida(dataDoDia(ang.inicio, a.dia), a.id)) {
  return {
    titulo: a.follow_up ? `Follow up com o proprietário: ${ang.titulo}` : `${a.nome}: ${ang.titulo}`,
    tipo: "tarefa",
    inicio: quando.toISOString(),
    origem: "angariacao",
    angariacao_acao_id: a.id,
    chave_automacao: `angariacao:${a.id}`,
  };
}

/** Cria as ações do plano e as respetivas tarefas no calendário. */
export async function criarPlano(
  ang: Angariacao,
  nomes: string[],
  incluirFollowUps: boolean,
  duracao: 120 | 180,
  extras: AcaoExtra[] = [],
  followUp?: OpcaoFollowUp
): Promise<string | null> {
  const sb = sbBrowser();
  if (duracao !== ang.duracao_dias) {
    const { error } = await sb.from("angariacoes").update({ duracao_dias: duracao }).eq("id", ang.id);
    if (error) return "Não foi possível guardar a duração.";
  }
  const linhas = linhasDoPlano(nomes, incluirFollowUps, duracao, extras, followUp && { ...followUp, inicio: ang.inicio });
  if (linhas.length === 0) return "Escolhe pelo menos uma ação.";
  const { data, error } = await sb
    .from("angariacao_acoes")
    .insert(linhas.map((l) => ({ ...l, angariacao_id: ang.id })))
    .select("*");
  if (error || !data) return "Não foi possível criar o plano.";
  const acoes = data as Acao[];
  const horas = await distribuirHoras(acoes.map((a) => ({ chave: a.id, dia: dataDoDia(ang.inicio, a.dia) })));
  const { error: e2 } = await sb.from("tarefas").insert(acoes.map((a, i) => tarefaDaAcao(a, ang, horas[i])));
  return e2 ? "O plano foi criado mas não foi possível pôr as tarefas no calendário." : null;
}

/**
 * Muda a frequência dos follow ups de um plano já criado: os follow ups por fazer a partir de hoje saem (e as tarefas
 * deles, em cascata) e entram os novos até ao fim do contrato. Os feitos e os que já passaram ficam como estão.
 */
export async function reagendarFollowUps(ang: Angariacao, acoes: Acao[], op: OpcaoFollowUp): Promise<string | null> {
  if (ang.vendido_em) return "O imóvel já está vendido.";
  const sb = sbBrowser();
  const hoje = Math.max(0, diaDeHoje(ang.inicio) - 1);
  const sair = acoes.filter((a) => a.follow_up && !a.feita && a.dia >= hoje).map((a) => a.id);
  if (sair.length) {
    const { error } = await sb.from("angariacao_acoes").delete().in("id", sair);
    if (error) return "Não foi possível mudar os follow ups.";
  }
  const dias = diasDeFollowUp(ang.inicio, ang.duracao_dias, op, hoje);
  if (dias.length === 0) return null;
  const { data, error } = await sb
    .from("angariacao_acoes")
    .insert(dias.map((dia) => ({ angariacao_id: ang.id, nome: NOME_FOLLOW_UP, dia, follow_up: true })))
    .select("*");
  if (error || !data) return "Não foi possível criar os novos follow ups.";
  const novas = data as Acao[];
  const horas = await distribuirHoras(novas.map((a) => ({ chave: a.id, dia: dataDoDia(ang.inicio, a.dia) })));
  const { error: e2 } = await sb.from("tarefas").insert(novas.map((a, i) => tarefaDaAcao(a, ang, horas[i])));
  return e2 ? "Os follow ups mudaram, mas não foi possível pô-los no calendário." : null;
}

/** Junta uma ação a um bloco (e a tarefa correspondente). */
export async function adicionarAcao(
  ang: Angariacao,
  nome: string,
  bloco: number,
  followUp = false
): Promise<string | null> {
  const sb = sbBrowser();
  const dia = followUp ? diaMeioBloco(bloco) : diaInicioBloco(bloco);
  const { data, error } = await sb
    .from("angariacao_acoes")
    .insert({ angariacao_id: ang.id, nome, dia, follow_up: followUp })
    .select("*")
    .single();
  if (error || !data) return "Não foi possível adicionar a ação.";
  const [hora] = await distribuirHoras([{ chave: (data as Acao).id, dia: dataDoDia(ang.inicio, (data as Acao).dia) }]);
  const { error: e2 } = await sb.from("tarefas").insert(tarefaDaAcao(data as Acao, ang, hora));
  return e2 ? "Ação criada, mas sem tarefa no calendário." : null;
}

/** Marca uma ação como feita/por fazer, mantendo a tarefa do calendário em sintonia. */
export async function marcarAcao(a: Acao, feita: boolean): Promise<string | null> {
  const sb = sbBrowser();
  const feita_em = feita ? new Date().toISOString() : null;
  const { error } = await sb.from("angariacao_acoes").update({ feita, feita_em }).eq("id", a.id);
  if (error) return "Não foi possível guardar.";
  await sb.from("tarefas").update({ feita, feita_em }).eq("angariacao_acao_id", a.id);
  return null;
}

/** "Vendido" em qualquer ponto do plano: as tarefas por fazer saem do calendário (reversível). */
export async function marcarVendido(ang: Angariacao, acoes: Acao[], vendidoEm: string | null): Promise<string | null> {
  const sb = sbBrowser();
  const { error } = await sb.from("angariacoes").update({ vendido_em: vendidoEm }).eq("id", ang.id);
  if (error) return "Não foi possível guardar.";
  const ids = acoes.map((a) => a.id);
  if (ids.length > 0) {
    await sb
      .from("tarefas")
      .update({ no_calendario: vendidoEm === null })
      .in("angariacao_acao_id", ids)
      .eq("feita", false);
  }
  return null;
}

/**
 * Muda o nome da angariação e leva atrás os sítios onde o nome antigo foi copiado:
 * as tarefas do plano no calendário (acabam em ": nome") e os imóveis dos compradores ligados a ela.
 */
export async function renomearAngariacao(ang: Pick<Angariacao, "id" | "titulo">, novo: string): Promise<string | null> {
  const titulo = novo.trim();
  if (!titulo) return "O nome não pode ficar vazio.";
  if (titulo === ang.titulo) return null;
  const sb = sbBrowser();
  const { error } = await sb.from("angariacoes").update({ titulo }).eq("id", ang.id);
  if (error) return "Não foi possível mudar o nome.";

  const { data: acoes } = await sb.from("angariacao_acoes").select("id").eq("angariacao_id", ang.id);
  const ids = (acoes ?? []).map((a) => a.id as string);
  if (ids.length > 0) {
    const { data: tarefas } = await sb.from("tarefas").select("id, titulo").in("angariacao_acao_id", ids);
    await Promise.all(
      (tarefas ?? [])
        .filter((t) => (t.titulo as string).endsWith(`: ${ang.titulo}`))
        .map((t) =>
          sb
            .from("tarefas")
            .update({ titulo: (t.titulo as string).slice(0, -ang.titulo.length) + titulo })
            .eq("id", t.id)
        )
    );
  }
  await sb.from("comprador_imoveis").update({ descricao: titulo }).eq("angariacao_id", ang.id).eq("descricao", ang.titulo);
  return null;
}

/**
 * Muda uma ação para outro dia do contrato (a tarefa do calendário acompanha).
 * A grelha mostra uma ação por linha e bloco, por isso não deixa pôr duas no mesmo bloco.
 */
export async function moverAcao(ang: Angariacao, a: Acao, outras: Acao[], novoDia: number): Promise<string | null> {
  if (novoDia < 0 || novoDia >= ang.duracao_dias) return `Escolhe um dia dentro do contrato (${ang.duracao_dias} dias).`;
  const bloco = blocoDeDia(novoDia);
  if (outras.some((x) => x.id !== a.id && x.nome === a.nome && blocoDeDia(x.dia) === bloco)) {
    return `Já existe "${a.nome}" nesse bloco de 10 dias.`;
  }
  const sb = sbBrowser();
  const { error } = await sb.from("angariacao_acoes").update({ dia: novoDia }).eq("id", a.id);
  if (error) return "Não foi possível mover a ação.";
  const [quando] = await distribuirHoras([{ chave: a.id, dia: dataDoDia(ang.inicio, novoDia) }]);
  const { error: e2 } = await sb.from("tarefas").update({ inicio: quando.toISOString() }).eq("angariacao_acao_id", a.id);
  return e2 ? "Ação mudada de dia, mas a tarefa do calendário não foi atualizada." : null;
}
