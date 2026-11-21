// Comercial: funil de leads, investimento por canal e simulador do plano (projeção a 12 meses).
// Dinheiro sempre em cêntimos. O código não traz preços nem custos da Ace Labs (o repositório é público): vêm da tabela
// plano_comercial, carregada com `npm run plano` a partir de business-center/plano-comercial/plano.json.

import type { Produto } from "./tipos";

// Leads ------------------------------------------------------------------------------------------------------------

export type Canal =
  | "linkedin"
  | "instagram"
  | "facebook"
  | "meta_ads"
  | "linkedin_ads"
  | "google_ads"
  | "indicacao"
  | "parceiro"
  | "outbound"
  | "telefone"
  | "presencial"
  | "evento"
  | "site"
  | "tester"
  | "outro";

export const ROTULO_CANAL: Record<Canal, string> = {
  linkedin: "LinkedIn (orgânico e mensagens)",
  instagram: "Instagram (orgânico e mensagens)",
  facebook: "Facebook e grupos",
  meta_ads: "Anúncios Meta (Instagram e Facebook)",
  linkedin_ads: "Anúncios LinkedIn",
  google_ads: "Anúncios Google",
  indicacao: "Indicação de cliente",
  parceiro: "Parceiro (contabilista, solicitador...)",
  outbound: "Email ou mensagem a frio",
  telefone: "Telefone",
  presencial: "Visita à agência",
  evento: "Evento ou feira",
  site: "Site acelabs.pt",
  tester: "Tester do Cockpit",
  outro: "Outro",
};
export const CANAIS = Object.keys(ROTULO_CANAL) as Canal[];

export type Segmento = "consultor" | "team_leader" | "agencia" | "investidor" | "outro";
export const ROTULO_SEGMENTO: Record<Segmento, string> = {
  consultor: "Consultor",
  team_leader: "Team leader",
  agencia: "Agência (diretor ou dono)",
  investidor: "Investidor ou gestor de património",
  outro: "Outro",
};

export type EstadoLead = "novo" | "contactado" | "conversa" | "proposta" | "ganho" | "perdido";
export const ETAPAS: EstadoLead[] = ["novo", "contactado", "conversa", "proposta", "ganho"];
export const ROTULO_ESTADO_LEAD: Record<EstadoLead, { texto: string; cor: "azul" | "verde" | "ambar" | "cinza" }> = {
  novo: { texto: "Novo", cor: "cinza" },
  contactado: { texto: "Contactado", cor: "azul" },
  conversa: { texto: "Conversa marcada ou feita", cor: "azul" },
  proposta: { texto: "Proposta enviada", cor: "ambar" },
  ganho: { texto: "Ganho", cor: "verde" },
  perdido: { texto: "Perdido", cor: "cinza" },
};

export type Lead = {
  id: string;
  nome: string;
  empresa: string | null;
  cargo: string | null;
  email: string | null;
  telemovel: string | null;
  localidade: string | null;
  segmento: Segmento;
  produto: Produto;
  canal: Canal;
  estado: EstadoLead;
  utilizadores: number;
  valor_setup: number;
  valor_mensal: number;
  proximo_passo: string | null;
  proximo_em: string | null;
  motivo_perda: string | null;
  dono: string | null;
  entidade_id: string | null;
  tester_id: string | null;
  notas: string | null;
  contactado_em: string | null;
  conversa_em: string | null;
  proposta_em: string | null;
  fechado_em: string | null;
  criado_em: string;
};

export type Investimento = { id: string; mes: string; canal: Canal; valor: number; notas: string | null };

/** Datas de etapa a gravar quando o estado muda: marca a etapa nova e as anteriores que ficaram por marcar. */
export function marcasDeEtapa(l: Pick<Lead, "contactado_em" | "conversa_em" | "proposta_em" | "fechado_em">, novo: EstadoLead, hoje: string) {
  const r: Partial<Record<"contactado_em" | "conversa_em" | "proposta_em" | "fechado_em", string | null>> = {};
  const nivel = { novo: 0, contactado: 1, conversa: 2, proposta: 3, ganho: 4, perdido: 0 }[novo];
  if (nivel >= 1 && !l.contactado_em) r.contactado_em = hoje;
  if (nivel >= 2 && !l.conversa_em) r.conversa_em = hoje;
  if (nivel >= 3 && !l.proposta_em) r.proposta_em = hoje;
  if (novo === "ganho" || novo === "perdido") r.fechado_em = l.fechado_em ?? hoje;
  else r.fechado_em = null;
  return r;
}

export const aberto = (l: Pick<Lead, "estado">) => l.estado !== "ganho" && l.estado !== "perdido";
export const atrasado = (l: Pick<Lead, "estado" | "proximo_em">, hoje: string) => aberto(l) && !!l.proximo_em && l.proximo_em < hoje;
/** Leads abertos sem próximo passo marcado: são os que se perdem. */
export const semPasso = (l: Pick<Lead, "estado" | "proximo_em">) => aberto(l) && !l.proximo_em;

/** Segunda-feira da semana de `dia` (AAAA-MM-DD). */
export function inicioSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** O que se fez esta semana (desde segunda): leads novos, contactados e conversas. */
export function atividadeSemana(leads: Lead[], hoje: string) {
  const de = inicioSemana(hoje);
  const na = (d: string | null) => !!d && d >= de && d <= hoje;
  return {
    desde: de,
    novos: leads.filter((l) => na(l.criado_em.slice(0, 10))).length,
    contactados: leads.filter((l) => na(l.contactado_em)).length,
    conversas: leads.filter((l) => na(l.conversa_em)).length,
    propostas: leads.filter((l) => na(l.proposta_em)).length,
    ganhos: leads.filter((l) => l.estado === "ganho" && na(l.fechado_em)).length,
  };
}

export type LinhaCanal = {
  canal: Canal;
  investido: number;
  leads: number;
  conversas: number;
  propostas: number;
  ganhos: number;
  /** Mensalidade e arranque dos ganhos. */
  mrrGanho: number;
  setupGanho: number;
  /** Custo por lead e por cliente (null quando não há leads/clientes ou não se investiu). */
  cpl: number | null;
  cac: number | null;
};

/** Funil e custos por canal, num período (meses AAAA-MM, inclusive; sem período = tudo). */
export function porCanal(leads: Lead[], investimentos: Investimento[], de?: string, ate?: string): LinhaCanal[] {
  const dentro = (mes: string) => (!de || mes >= de) && (!ate || mes <= ate);
  const m = new Map<Canal, LinhaCanal>();
  const linha = (c: Canal) => {
    if (!m.has(c)) m.set(c, { canal: c, investido: 0, leads: 0, conversas: 0, propostas: 0, ganhos: 0, mrrGanho: 0, setupGanho: 0, cpl: null, cac: null });
    return m.get(c)!;
  };
  for (const i of investimentos) if (dentro(i.mes.slice(0, 7))) linha(i.canal).investido += i.valor;
  for (const l of leads) {
    if (!dentro(l.criado_em.slice(0, 7))) continue;
    const r = linha(l.canal);
    r.leads++;
    if (l.conversa_em) r.conversas++;
    if (l.proposta_em) r.propostas++;
    if (l.estado === "ganho") {
      r.ganhos++;
      r.mrrGanho += l.valor_mensal;
      r.setupGanho += l.valor_setup;
    }
  }
  const r = [...m.values()];
  for (const x of r) {
    x.cpl = x.investido && x.leads ? Math.round(x.investido / x.leads) : null;
    x.cac = x.investido && x.ganhos ? Math.round(x.investido / x.ganhos) : null;
  }
  return r.sort((a, b) => b.ganhos - a.ganhos || b.leads - a.leads || b.investido - a.investido);
}

/** Taxa em percentagem inteira (null sem base). */
export const taxa = (parte: number, total: number) => (total ? Math.round((parte / total) * 100) : null);

/** Mensagem pronta: troca {nome}, {primeiro_nome}, {empresa} e {localidade} pelos dados do lead. */
export function preencherMensagem(texto: string, l: Pick<Lead, "nome" | "empresa" | "localidade">): string {
  const primeiro = l.nome.trim().split(/\s+/)[0] ?? "";
  return texto
    .replace(/\{primeiro_nome\}/g, primeiro)
    .replace(/\{nome\}/g, l.nome.trim())
    .replace(/\{empresa\}/g, l.empresa?.trim() || "a vossa agência")
    .replace(/\{localidade\}/g, l.localidade?.trim() || "aí");
}

// Plano e simulador -------------------------------------------------------------------------------------------------

export type ProdutoPlano = "cockpit" | "cpcv" | "painel" | "diagnostico";
export const PRODUTOS_PLANO: ProdutoPlano[] = ["cockpit", "cpcv", "painel", "diagnostico"];
export const ROTULO_PRODUTO_PLANO: Record<ProdutoPlano, { nome: string; unidade: string; unidades: string }> = {
  cockpit: { nome: "Cockpit", unidade: "consultor", unidades: "consultores" },
  cpcv: { nome: "CPCV com IA", unidade: "agência", unidades: "agências" },
  painel: { nome: "Painel de Gestão", unidade: "cliente", unidades: "clientes" },
  diagnostico: { nome: "Diagnóstico", unidade: "diagnóstico", unidades: "diagnósticos" },
};

/** Fases do primeiro ano, em meses: arranque (3), tração (3) e crescimento (6). */
export const FASES = [
  { nome: "Arranque", meses: 3 },
  { nome: "Tração", meses: 3 },
  { nome: "Crescimento", meses: 6 },
] as const;

export type Preco = { arranque: number; mensal: number; variavel: number };
export type LinhaCusto = { nome: string; valor: number; nota?: string };
export type Mensagem = { titulo: string; canal: string; texto: string };

export type Pressupostos = {
  /** Primeiro mês do plano, AAAA-MM. */
  inicio: string;
  precos: Record<ProdutoPlano, Preco>;
  /** Saída mensal de consultores do Cockpit, em percentagem (ex. 4 = 4% por mês). Os outros têm contrato de 12 meses. */
  churnCockpit: number;
  /** Clientes novos em cada fase (arranque, tração, crescimento). */
  metas: Record<ProdutoPlano, [number, number, number]>;
  custosFixos: LinhaCusto[];
  /** Investimento mensal planeado por canal. */
  investimento: { canal: Canal; valor: number }[];
  /** Metas de atividade por semana (dos dois sócios juntos). */
  atividade: { contactos: number; conversas: number };
  mensagens: Mensagem[];
};

const PRECO_VAZIO: Preco = { arranque: 0, mensal: 0, variavel: 0 };

export function pressupostosVazios(inicio: string): Pressupostos {
  return {
    inicio,
    precos: { cockpit: { ...PRECO_VAZIO }, cpcv: { ...PRECO_VAZIO }, painel: { ...PRECO_VAZIO }, diagnostico: { ...PRECO_VAZIO } },
    churnCockpit: 0,
    metas: { cockpit: [0, 0, 0], cpcv: [0, 0, 0], painel: [0, 0, 0], diagnostico: [0, 0, 0] },
    custosFixos: [],
    investimento: [],
    atividade: { contactos: 0, conversas: 0 },
    mensagens: [],
  };
}

const inteiroPositivo = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
const numeroPositivo = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
const texto = (v: unknown) => (typeof v === "string" ? v : "");

/** Lê os pressupostos guardados (jsonb), aceitando campos em falta ou estragados: o que não presta fica a zero. */
export function lerPressupostos(v: unknown, inicioPorOmissao: string): Pressupostos {
  const p = pressupostosVazios(inicioPorOmissao);
  if (!v || typeof v !== "object") return p;
  const o = v as Record<string, unknown>;
  if (typeof o.inicio === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(o.inicio)) p.inicio = o.inicio;
  const precos = (o.precos ?? {}) as Record<string, Record<string, unknown>>;
  const metas = (o.metas ?? {}) as Record<string, unknown>;
  for (const k of PRODUTOS_PLANO) {
    const x = precos[k] ?? {};
    p.precos[k] = { arranque: inteiroPositivo(x.arranque), mensal: inteiroPositivo(x.mensal), variavel: inteiroPositivo(x.variavel) };
    const mt = Array.isArray(metas[k]) ? (metas[k] as unknown[]) : [];
    p.metas[k] = [0, 1, 2].map((i) => inteiroPositivo(mt[i])) as [number, number, number];
  }
  p.churnCockpit = Math.min(100, numeroPositivo(o.churnCockpit));
  if (Array.isArray(o.custosFixos))
    p.custosFixos = o.custosFixos
      .map((c) => ({ nome: texto((c as LinhaCusto)?.nome).trim(), valor: inteiroPositivo((c as LinhaCusto)?.valor), nota: texto((c as LinhaCusto)?.nota).trim() || undefined }))
      .filter((c) => c.nome);
  if (Array.isArray(o.investimento))
    p.investimento = o.investimento
      .map((c) => ({ canal: (c as { canal: Canal })?.canal, valor: inteiroPositivo((c as { valor: number })?.valor) }))
      .filter((c) => CANAIS.includes(c.canal) && c.valor > 0);
  const at = (o.atividade ?? {}) as Record<string, unknown>;
  p.atividade = { contactos: inteiroPositivo(at.contactos), conversas: inteiroPositivo(at.conversas) };
  if (Array.isArray(o.mensagens))
    p.mensagens = o.mensagens
      .map((m) => ({ titulo: texto((m as Mensagem)?.titulo).trim(), canal: texto((m as Mensagem)?.canal).trim(), texto: texto((m as Mensagem)?.texto) }))
      .filter((m) => m.titulo && m.texto.trim());
  return p;
}

export const somaFixos = (p: Pressupostos) => p.custosFixos.reduce((s, c) => s + c.valor, 0);
export const somaInvestimento = (p: Pressupostos) => p.investimento.reduce((s, c) => s + c.valor, 0);

/** "2026-12" + 2 -> "2027-02" */
export function somarMeses(anoMes: string, n: number): string {
  const [a, m] = anoMes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/**
 * Distribui `total` clientes novos por `meses` meses, em números inteiros e o mais regular possível (os de uma fase com 1
 * cliente entram a meio da fase, não no primeiro mês).
 */
export function distribuir(total: number, meses: number): number[] {
  const r = Array.from({ length: meses }, () => 0);
  // O i-ésimo cliente entra no meio da sua "fatia" da fase.
  for (let i = 1; i <= total; i++) r[Math.min(meses - 1, Math.floor(((i - 0.5) * meses) / total))]++;
  return r;
}

export type MesPlano = {
  mes: string;
  novos: Record<ProdutoPlano, number>;
  /** Clientes ativos no fim do mês (o Cockpit pode ter casas decimais por causa da saída mensal). */
  ativos: Record<ProdutoPlano, number>;
  mrr: number;
  receita: number;
  custos: number;
  resultado: number;
  acumulado: number;
};

/** Projeção a 12 meses. `fator` multiplica as metas (0,5 conservador, 1 realista, 1,5 otimista). */
export function projetar(p: Pressupostos, fator = 1): MesPlano[] {
  const novosPorMes = {} as Record<ProdutoPlano, number[]>;
  for (const k of PRODUTOS_PLANO) {
    // Metas multiplicadas pelo fator: arredonda-se para baixo e o que sobra passa para a fase seguinte (meio cliente no
    // conservador não é um cliente, mas dois meios são).
    let resto = 0;
    novosPorMes[k] = FASES.flatMap((f, i) => {
      const exato = p.metas[k][i] * fator + resto;
      const n = Math.floor(exato + 1e-9);
      resto = exato - n;
      return distribuir(n, f.meses);
    });
  }
  const fixos = somaFixos(p) + somaInvestimento(p);
  const churn = p.churnCockpit / 100;
  const ativos: Record<ProdutoPlano, number> = { cockpit: 0, cpcv: 0, painel: 0, diagnostico: 0 };
  const r: MesPlano[] = [];
  let acumulado = 0;
  for (let i = 0; i < 12; i++) {
    const novos = {} as Record<ProdutoPlano, number>;
    let receita = 0;
    let variaveis = 0;
    for (const k of PRODUTOS_PLANO) {
      novos[k] = novosPorMes[k][i];
      const pr = p.precos[k];
      if (k === "diagnostico") {
        // Pago uma vez; não fica cliente ativo com mensalidade.
        receita += novos[k] * pr.arranque;
        variaveis += novos[k] * pr.variavel;
        continue;
      }
      const base = k === "cockpit" ? ativos[k] * (1 - churn) : ativos[k];
      ativos[k] = base + novos[k];
      receita += novos[k] * pr.arranque + Math.round(ativos[k] * pr.mensal);
      variaveis += Math.round(ativos[k] * pr.variavel);
    }
    const mrr = PRODUTOS_PLANO.filter((k) => k !== "diagnostico").reduce((s, k) => s + Math.round(ativos[k] * p.precos[k].mensal), 0);
    const custos = fixos + variaveis;
    const resultado = receita - custos;
    acumulado += resultado;
    r.push({ mes: somarMeses(p.inicio, i), novos, ativos: { ...ativos }, mrr, receita, custos, resultado, acumulado });
  }
  return r;
}

export type ResumoCenario = {
  fator: number;
  mrrFinal: number;
  receitaAno: number;
  custosAno: number;
  resultadoAno: number;
  /** Ponto mais baixo do acumulado: o dinheiro que é preciso ter (ou pôr) para chegar ao fim do ano. */
  necessidade: number;
  /** Primeiro mês em que a mensalidade recorrente paga os custos do mês (fixos, canais e variáveis). */
  mesEquilibrio: string | null;
};

export function resumirCenario(p: Pressupostos, fator: number): ResumoCenario {
  const m = projetar(p, fator);
  const eq = m.find((x) => x.mrr >= x.custos);
  return {
    fator,
    mrrFinal: m[11].mrr,
    receitaAno: m.reduce((s, x) => s + x.receita, 0),
    custosAno: m.reduce((s, x) => s + x.custos, 0),
    resultadoAno: m[11].acumulado,
    necessidade: Math.min(0, ...m.map((x) => x.acumulado)),
    mesEquilibrio: eq ? eq.mes : null,
  };
}

export const CENARIOS = [
  { nome: "Conservador", fator: 0.5 },
  { nome: "Realista", fator: 1 },
  { nome: "Otimista", fator: 1.5 },
] as const;

/**
 * Economia por cliente: margem por mês, valor de um cliente ao longo da vida (LTV), quanto se pode gastar para o
 * ganhar (CAC máximo = LTV / 3, a regra habitual) e quantos clientes só deste produto pagam os custos fixos.
 * Sem saída mensal, conta-se uma vida de 24 meses (contrato de 12 meses renovado uma vez).
 */
export function economiaPorCliente(p: Pressupostos, k: ProdutoPlano) {
  const pr = p.precos[k];
  const margem = pr.mensal - pr.variavel;
  const meses = k === "cockpit" && p.churnCockpit > 0 ? 100 / p.churnCockpit : k === "diagnostico" ? 0 : 24;
  const ltv = Math.round(pr.arranque + Math.max(0, margem) * meses);
  const fixos = somaFixos(p);
  return {
    margem,
    meses: Math.round(meses * 10) / 10,
    ltv,
    cacMaximo: Math.round(ltv / 3),
    paraPagarFixos: margem > 0 ? Math.ceil(fixos / margem) : null,
  };
}

/** Plano vs real: a mensalidade (MRR) que o plano previa para o mês de `hoje`. Null fora dos 12 meses. */
export function mrrPrevisto(p: Pressupostos, hoje: string): number | null {
  const m = projetar(p, 1).find((x) => x.mes === hoje.slice(0, 7));
  return m ? m.mrr : null;
}

// Calculadora "e se" ----------------------------------------------------------------------------------------------

/** Entradas da calculadora. Dinheiro em cêntimos, percentagens como números (4 = 4%). */
export type EntradasCalculadora = {
  /** Mensalidade de uma subscrição. */
  preco: number;
  /** Pago uma vez, quando o cliente entra. */
  arranque: number;
  /** Custo de servir um cliente por mês (alojamento, IA, SMS). */
  variavel: number;
  /** Clientes que saem por mês, em %. Zero conta-se como uma vida de 60 meses. */
  saida: number;
  /** Clientes ativos no cenário. */
  clientes: number;
  fixos: number;
  /** Gasto mensal em canais (anúncios, eventos, ofertas). */
  marketing: number;
  /** Lucro mensal que se quer tirar, depois de pagar tudo. */
  objetivo: number;
  /** Custo por lead. */
  cpl: number;
  /** Leads que viram clientes, em %. */
  conversao: number;
  /** Outros custos de cada cliente ganho (comissão, deslocação, oferta). */
  extra: number;
};

export const VIDA_SEM_SAIDA = 60;

const precisam = (custo: number, margem: number) => (margem > 0 ? Math.ceil(Math.max(0, custo) / margem) : null);

/** Ativos ao fim de cada mês, a começar do zero, com `novos` clientes por mês e saída mensal `saida` (%). */
export function mesesAte(alvo: number, novos: number, saida: number, limite = 120): number | null {
  if (alvo <= 0) return 0;
  let ativos = 0;
  for (let m = 1; m <= limite; m++) {
    ativos = ativos * (1 - saida / 100) + novos;
    if (ativos + 1e-9 >= alvo) return m;
  }
  return null;
}

export function calcular(e: EntradasCalculadora) {
  const margem = e.preco - e.variavel;
  const vida = e.saida > 0 ? 100 / e.saida : VIDA_SEM_SAIDA;
  const custoTudo = e.fixos + e.marketing;
  const cac = e.conversao > 0 ? Math.round((e.cpl * 100) / e.conversao) + e.extra : null;
  const ltv = Math.round(e.arranque + Math.max(0, margem) * vida);
  const novosPorMes = cac && cac > 0 ? e.marketing / cac : null;
  const paraObjetivo = precisam(custoTudo + e.objetivo, margem);
  return {
    margem,
    vida: Math.round(vida * 10) / 10,
    mrr: e.clientes * e.preco,
    resultado: e.clientes * margem - custoTudo,
    paraFixos: precisam(e.fixos, margem),
    paraTudo: precisam(custoTudo, margem),
    paraObjetivo,
    /** Mensalidade que faz N clientes pagarem tudo (sem e com o objetivo). */
    precoTudo: e.clientes > 0 ? Math.ceil(custoTudo / e.clientes) + e.variavel : null,
    precoObjetivo: e.clientes > 0 ? Math.ceil((custoTudo + e.objetivo) / e.clientes) + e.variavel : null,
    cac,
    leadsPorCliente: e.conversao > 0 ? 100 / e.conversao : null,
    ltv,
    cacMaximo: Math.round(ltv / 3),
    racio: cac ? ltv / cac : null,
    /** Meses de margem para recuperar o custo de o ganhar (o arranque já paga parte). */
    retorno: cac !== null && margem > 0 ? Math.max(0, cac - e.arranque) / margem : null,
    novosPorMes,
    /** Clientes novos por mês só para não perder os N que já há. */
    paraManter: (e.clientes * e.saida) / 100,
    /** Onde os ativos param de crescer com este orçamento (entram tantos como saem). */
    teto: novosPorMes !== null && e.saida > 0 ? novosPorMes / (e.saida / 100) : null,
    mesesObjetivo: paraObjetivo !== null && novosPorMes ? mesesAte(paraObjetivo, novosPorMes, e.saida) : null,
  };
}

/** Preços à volta do atual (metade ao dobro), arredondados ao euro, sem repetidos. */
export function precosVizinhos(preco: number): number[] {
  if (preco <= 0) return [];
  const v = [0.5, 0.75, 1, 1.25, 1.5, 2].map((f) => (f === 1 ? preco : Math.max(100, Math.round((preco * f) / 100) * 100)));
  return [...new Set(v)].sort((a, b) => a - b);
}
