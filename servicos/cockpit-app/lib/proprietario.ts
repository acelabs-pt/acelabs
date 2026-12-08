import { sbBrowser } from "@/lib/supabase-browser";

export type EstadoProprietario =
  | "lead"
  | "reuniao_marcada"
  | "reuniao_angariacao"
  | "dossier_enviado"
  | "follow_up"
  | "angariado"
  | "perdido";

// Funil do desenho. "perdido" fica fora do funil. Todo o proprietário novo entra como "lead" e só passa a "reunião agendada"
// quando o consultor marca a reunião de angariação (ver marcarReuniao na ficha). Os ids antigos mantêm-se, só os nomes mudaram.
export const FUNIL_PROP: { id: EstadoProprietario; label: string }[] = [
  { id: "lead", label: "Lead" },
  { id: "reuniao_marcada", label: "Reunião agendada" },
  { id: "reuniao_angariacao", label: "Reunião realizada" },
  { id: "dossier_enviado", label: "Envio de dossiê digital" },
  { id: "follow_up", label: "Em processo de follow-up" },
  { id: "angariado", label: "Angariado" },
];

export function labelEstadoProp(e: EstadoProprietario): string {
  return e === "perdido" ? "Perdido" : FUNIL_PROP.find((f) => f.id === e)!.label;
}

export function indiceFunilProp(e: EstadoProprietario): number {
  return FUNIL_PROP.findIndex((f) => f.id === e);
}

export type Proprietario = {
  id: string;
  contacto_id: string;
  link_imovel: string | null;
  tipo_negocio: string | null;
  tipo_imovel: string | null;
  distrito: string | null;
  concelho: string | null;
  freguesia: string | null;
  tipologia: string | null;
  valor: number | null;
  estado: EstadoProprietario;
  estado_desde: string;
  reuniao_em: string | null;
  created_at: string;
  contactos: {
    id: string;
    nome: string;
    telemovel: string | null;
    email: string | null;
    canal_origem: string | null;
    observacoes: string | null;
  };
};

// Documentos do proprietário para a angariação e a escritura (lista definida pelo Miguel).
export const DOCUMENTOS_PROPRIETARIO = [
  "Documentos de Identificação",
  "Certidão Permanente do Registo Predial",
  "Caderneta Predial Urbana",
  "Licença de Utilização",
  "Certificado Energético",
  "Ficha Técnica de Habitação (se aplicável)",
  "Declaração de Não Dívida ao Condomínio",
  "Procuração (se aplicável)",
];

/** Etiqueta com a distância à reunião de angariação: "Reunião hoje", "Reunião há 5 dias", "Reunião daqui a 2 dias". */
export function etiquetaReuniao(iso: string, agora: Date = new Date()): string {
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(new Date(iso))) / 86400000);
  if (dias === 0) return "Reunião hoje";
  if (dias === 1) return "Reunião ontem";
  if (dias === -1) return "Reunião amanhã";
  const n = Math.abs(dias);
  const tempo = n < 14 ? `${n} dias` : n < 60 ? `${Math.floor(n / 7)} semanas` : `${Math.floor(n / 30)} meses`;
  return dias > 0 ? `Reunião há ${tempo}` : `Reunião daqui a ${tempo}`;
}

export type Chamada = { id: string; ocorreu_em: string; observacoes: string | null };

const H = 3600_000;
const D = 24 * H;

// Calendário de follow-ups do desenho, todos relativos à data/hora da reunião de angariação.
function plano(nome: string, reuniao: Date) {
  const em = (ms: number) => new Date(reuniao.getTime() + ms);
  return [
    { k: "reuniao", tipo: "evento", quando: reuniao, titulo: `Reunião de angariação: ${nome}` },
    { k: "agradecimento", tipo: "tarefa", quando: em(5 * H), titulo: `Mensagem de agradecimento a ${nome}` },
    { k: "dossier", tipo: "tarefa", quando: em(2 * D), titulo: `Enviar Dossier Digital + página de Instagram a ${nome}` },
    { k: "vendido", tipo: "tarefa", quando: em(7 * D), titulo: `Chamada de follow-up a ${nome}` },
    { k: "fu1", tipo: "tarefa", quando: em(14 * D), titulo: `Chamada de follow-up a ${nome}` },
    { k: "fu2", tipo: "tarefa", quando: em(22 * D), titulo: `Chamada de follow-up a ${nome}` },
    { k: "angariar", tipo: "tarefa", quando: em(30 * D), titulo: `Chamada de follow-up a ${nome} para fechar a angariação` },
  ];
}

const chave = (propId: string, k: string) => `proprietario:${propId}:${k}`;

/**
 * Cria (ou reagenda, se a reunião mudou) todas as tarefas do plano de follow-up.
 * As já concluídas não são mexidas. Idempotente graças à chave_automacao.
 */
export async function agendarFollowUps(
  p: { id: string; contacto_id: string; nome: string },
  reuniao: Date
): Promise<void> {
  const sb = sbBrowser();
  // o aviso de 2 horas antes já não faz parte do plano: tira os que ficaram de antes e ainda estão por fazer
  await sb.from("tarefas").delete().eq("chave_automacao", chave(p.id, "aviso")).eq("feita", false);
  const itens = plano(p.nome, reuniao);
  const { data: existentes } = await sb
    .from("tarefas")
    .select("id, chave_automacao, feita")
    .in("chave_automacao", itens.map((i) => chave(p.id, i.k)));
  const porChave = new Map((existentes ?? []).map((e) => [e.chave_automacao, e]));

  const novas = [];
  for (const i of itens) {
    const ex = porChave.get(chave(p.id, i.k));
    if (!ex) {
      novas.push({
        titulo: i.titulo,
        tipo: i.tipo,
        inicio: i.quando.toISOString(),
        origem: "proprietario",
        proprietario_id: p.id,
        contacto_id: p.contacto_id,
        chave_automacao: chave(p.id, i.k),
      });
    } else if (!ex.feita) {
      await sb.from("tarefas").update({ inicio: i.quando.toISOString(), titulo: i.titulo }).eq("id", ex.id);
    }
  }
  if (novas.length > 0) await sb.from("tarefas").insert(novas);
}

// Ao avançar no funil, as tarefas dessa fase ficam como feitas (em "angariado" apagam-se as que faltam, ver abaixo).
const TAREFAS_POR_ESTADO: Partial<Record<EstadoProprietario, string[]>> = {
  reuniao_angariacao: ["reuniao"],
  dossier_enviado: ["dossier"],
  follow_up: ["vendido"],
};

// Quando o proprietário fica angariado, o plano de follow-up deixa de fazer sentido: as automações que ainda estão por fazer
// são apagadas (as que já foram feitas ficam no histórico). Tarefas manuais e as do plano da angariação não se tocam.
export async function limparAutomacoesAoAngariar(propId: string): Promise<void> {
  await sbBrowser()
    .from("tarefas")
    .delete()
    .like("chave_automacao", `proprietario:${propId}:%`)
    .eq("feita", false);
}

// A chamada de angariação foi feita mas o proprietário não angariou (fica perdido): só essa tarefa fica feita, o resto mantém-se.
export async function concluirChamadaDeAngariacao(propId: string): Promise<void> {
  await sbBrowser()
    .from("tarefas")
    .update({ feita: true, feita_em: new Date().toISOString() })
    .eq("chave_automacao", chave(propId, "angariar"))
    .eq("feita", false);
}

export async function concluirTarefasDaFase(propId: string, estado: EstadoProprietario): Promise<void> {
  if (estado === "angariado") return limparAutomacoesAoAngariar(propId);
  const ks = TAREFAS_POR_ESTADO[estado];
  if (!ks) return;
  await sbBrowser()
    .from("tarefas")
    .update({ feita: true, feita_em: new Date().toISOString() })
    .in("chave_automacao", ks.map((k) => chave(propId, k)))
    .eq("feita", false);
}

// Ao marcar uma tarefa como feita, o proprietário avança para esta fase do funil.
// "agradecimento" não tem fase própria (acontece depois da reunião).
export const ESTADO_POR_TAREFA: Record<string, EstadoProprietario> = {
  reuniao: "reuniao_angariacao",
  dossier: "dossier_enviado",
  vendido: "follow_up",
  fu1: "follow_up",
  fu2: "follow_up",
  angariar: "angariado",
};

// "proprietario:<id>:<k>" -> k
export function tipoDaTarefa(chave: string | null): string | null {
  const partes = chave?.split(":");
  return partes && partes[0] === "proprietario" ? partes[2] ?? null : null;
}
