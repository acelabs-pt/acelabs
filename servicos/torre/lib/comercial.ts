// Leads: tipos e datas de etapa (usados pela página Leads). Dinheiro sempre em cêntimos.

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
