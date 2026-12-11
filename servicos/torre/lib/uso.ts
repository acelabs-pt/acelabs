// Uso do Cockpit por agente (cada agente é uma empresa no Cockpit). Os dados vêm da função gerir-acessos do Cockpit (acao "uso"):
// só contagens e datas, nunca dados dos clientes dos agentes. Aqui ficam as contas, sem rede, para se poderem testar.

export type MembroUso = {
  email: string;
  nome: string | null;
  criado_em: string;
  ultimo_login: string | null;
  notificacoes: string[];
  google: string | null;
};

export type EmpresaUso = {
  codigo: string;
  nome: string;
  suspensa: boolean;
  criada_em: string;
  estado: string | null;
  responsavel: string | null;
  membros: MembroUso[];
  totais: Record<string, number>;
  dias: Record<string, number>;
  tipos: Record<string, number>;
  ultima_atividade: string | null;
};

/** Saúde da recolha dos Imóveis do mercado, por portal (gerir-acessos/mercado.ts). null quando o Cockpit não a conseguiu ler. */
export type MercadoPortal = { portal: string; ativos: number; particulares: number; ultimo_em: string | null; novos: Record<string, number> };
export type MercadoUso = { dias: number; portais: MercadoPortal[] };

export type UsoCockpit = { gerado_em: string; dias: number; empresas: EmpresaUso[]; mercado?: MercadoUso | null };

export type EstadoPortal = "a_receber" | "calado" | "parado" | "sem_registo";

/**
 * Um portal está "calado" quando não manda nada há mais de 36 horas (é quando a rotina do Gmail avisa) e "parado" depois de
 * 14 dias (deixou de ser usado ou a pesquisa foi apagada). Sem hora registada (Cockpit sem migration_particulares.sql): sem registo.
 */
export function estadoPortal(ultimoEm: string | null, agora: Date = new Date()): EstadoPortal {
  if (!ultimoEm) return "sem_registo";
  const horas = (agora.getTime() - new Date(ultimoEm).getTime()) / 36e5;
  if (horas > 14 * 24) return "parado";
  if (horas > 36) return "calado";
  return "a_receber";
}

export type EstadoUso = "ativo" | "a_arrefecer" | "parado" | "nunca_entrou" | "suspenso";

export const ESTADOS_USO: { valor: EstadoUso; texto: string; cor: "verde" | "ambar" | "cinza" | "azul" }[] = [
  { valor: "ativo", texto: "Ativo", cor: "verde" },
  { valor: "a_arrefecer", texto: "A arrefecer", cor: "ambar" },
  { valor: "parado", texto: "Parado", cor: "ambar" },
  { valor: "nunca_entrou", texto: "Nunca entrou", cor: "cinza" },
  { valor: "suspenso", texto: "Suspenso", cor: "cinza" },
];

/** Os nomes dos tipos de atividade, pela ordem em que aparecem. */
export const TIPOS_ATIVIDADE: [string, string][] = [
  ["contactos", "Contactos"],
  ["compradores", "Compradores"],
  ["proprietarios", "Proprietários"],
  ["angariacoes", "Angariações"],
  ["acoes_angariacao", "Ações de angariação feitas"],
  ["chamadas", "Chamadas"],
  ["visitas", "Visitas"],
  ["propostas", "Propostas"],
  ["documentos", "Documentos"],
  ["tarefas_criadas", "Tarefas criadas"],
  ["tarefas_feitas", "Tarefas feitas"],
  ["reportes", "Reportes de problemas"],
];

const DIA = 864e5;
const diaIso = (d: Date) => d.toISOString().slice(0, 10);

/** Dias inteiros entre uma data (ISO) e hoje (AAAA-MM-DD, em Lisboa). */
export function diasDesde(iso: string | null, hoje: string): number | null {
  if (!iso) return null;
  const d = Date.parse(hoje) - Date.parse(iso.slice(0, 10));
  return Math.max(0, Math.round(d / DIA));
}

/**
 * Ativo: fez alguma coisa nos últimos 7 dias. A arrefecer: há 8 a 14 dias. Parado: há mais de 14 dias (ou nunca fez nada,
 * mas já entrou). Nunca entrou: ninguém da empresa fez login.
 */
export function estadoUso(e: EmpresaUso, hoje: string): EstadoUso {
  if (e.suspensa) return "suspenso";
  if (!e.membros.some((m) => m.ultimo_login)) return "nunca_entrou";
  const ultimoLogin = e.membros.map((m) => m.ultimo_login).filter(Boolean).sort().pop() ?? null;
  const ultima = [e.ultima_atividade, ultimoLogin].filter(Boolean).sort().pop() ?? null;
  const d = diasDesde(ultima, hoje);
  if (d === null || d > 14) return "parado";
  return d <= 7 ? "ativo" : "a_arrefecer";
}

/** Os últimos n dias (do mais antigo para hoje), com o número de ações em cada um. */
export function serieDias(dias: Record<string, number>, hoje: string, n = 30): { dia: string; n: number }[] {
  const fim = new Date(`${hoje}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const dia = diaIso(new Date(fim.getTime() - (n - 1 - i) * DIA));
    return { dia, n: dias[dia] ?? 0 };
  });
}

/** Soma das ações nos últimos n dias e em quantos desses dias houve alguma. */
export function somaDias(dias: Record<string, number>, hoje: string, n: number): { acoes: number; diasComUso: number } {
  const s = serieDias(dias, hoje, n);
  return { acoes: s.reduce((a, x) => a + x.n, 0), diasComUso: s.filter((x) => x.n > 0).length };
}

/** Nome para mostrar: o da conta (ou o email) do primeiro membro; sem membros, o da empresa. */
export function nomeAgente(e: EmpresaUso): string {
  const m = e.membros[0];
  return m?.nome?.trim() || m?.email || e.nome;
}

/** Ordem da lista: primeiro os que pedem atenção (parados, a arrefecer, nunca entraram), depois os ativos; dentro, por nome. */
export function ordenarUso(lista: EmpresaUso[], hoje: string): EmpresaUso[] {
  const peso: Record<EstadoUso, number> = { parado: 0, a_arrefecer: 1, nunca_entrou: 2, ativo: 3, suspenso: 4 };
  return [...lista].sort((a, b) => peso[estadoUso(a, hoje)] - peso[estadoUso(b, hoje)] || nomeAgente(a).localeCompare(nomeAgente(b), "pt"));
}

export function contarEstados(lista: EmpresaUso[], hoje: string): Record<EstadoUso, number> {
  const r: Record<EstadoUso, number> = { ativo: 0, a_arrefecer: 0, parado: 0, nunca_entrou: 0, suspenso: 0 };
  for (const e of lista) r[estadoUso(e, hoje)]++;
  return r;
}
