"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exigirSocio } from "@/lib/sessao";
import { paraCentimos } from "@/lib/dinheiro";
import { lerData } from "@/lib/extrato";
import { hojeLisboa } from "@/lib/texto";
import {
  CANAIS,
  PRODUTOS_PLANO,
  ROTULO_ESTADO_LEAD,
  ROTULO_SEGMENTO,
  lerPressupostos,
  marcasDeEtapa,
  type Canal,
  type EstadoLead,
  type Lead,
  type Mensagem,
  type Pressupostos,
  type ProdutoPlano,
} from "@/lib/comercial";
import type { Resposta } from "./acoes";

const PRODUTOS = ["diagnostico", "painel", "automacao", "formacao", "cpcv", "cockpit", "medida"];

function txt(f: FormData, k: string): string {
  return String(f.get(k) ?? "").trim();
}
function opc(f: FormData, k: string): string | null {
  return txt(f, k) || null;
}
function erroDe(e: { message: string } | null): Resposta | null {
  if (!e) return null;
  if (e.message.includes("violates check constraint") || e.message.includes("invalid input")) return { erro: "Algum valor não é válido." };
  if (e.message.includes("duplicate key")) return { erro: "Esse registo já existe." };
  if (e.message.includes("does not exist") || e.message.includes("schema cache")) return { erro: "Falta correr o SQL do Comercial (supabase/migration_comercial.sql)." };
  return { erro: e.message };
}
function atualizar() {
  revalidatePath("/", "layout");
}
/** Valor em euros escrito à mão; vazio = 0; null se não for número. */
function euros(f: FormData, k: string): number | null {
  const t = txt(f, k);
  if (!t) return 0;
  const c = paraCentimos(t);
  return c === null || c < 0 ? null : c;
}

async function lerPlano(s: Awaited<ReturnType<typeof exigirSocio>>["s"]): Promise<{ p: Pressupostos; texto: string }> {
  const { data } = await s.from("plano_comercial").select("pressupostos, texto").eq("id", 1).maybeSingle();
  return { p: lerPressupostos(data?.pressupostos, hojeLisboa().slice(0, 7)), texto: (data?.texto as string) ?? "" };
}

// Leads -------------------------------------------------------------------------------------------------------------

function camposLead(f: FormData, p: Pressupostos | null): { erro: string } | Record<string, unknown> {
  const nome = txt(f, "nome");
  if (!nome) return { erro: "Falta o nome." };
  const segmento = txt(f, "segmento") || "consultor";
  if (!(segmento in ROTULO_SEGMENTO)) return { erro: "Segmento inválido." };
  const produto = txt(f, "produto") || "cockpit";
  if (!PRODUTOS.includes(produto)) return { erro: "Produto inválido." };
  const canal = txt(f, "canal") || "outbound";
  if (!CANAIS.includes(canal as Canal)) return { erro: "Canal inválido." };
  const email = opc(f, "email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: "O email não parece válido." };
  const utilizadores = Number(txt(f, "utilizadores") || "1");
  if (!Number.isInteger(utilizadores) || utilizadores < 1) return { erro: "O número de utilizadores tem de ser 1 ou mais." };
  let setup = euros(f, "valor_setup");
  let mensal = euros(f, "valor_mensal");
  if (setup === null || mensal === null) return { erro: "Os valores têm de ser números positivos." };
  // Sem valores escritos, usa os preços do plano (no Cockpit, o preço por consultor vezes os consultores).
  if (p && !setup && !mensal && (PRODUTOS_PLANO as string[]).includes(produto)) {
    const pr = p.precos[produto as ProdutoPlano];
    setup = pr.arranque;
    mensal = produto === "cockpit" ? pr.mensal * utilizadores : pr.mensal;
  }
  const proximo_em = txt(f, "proximo_em") ? lerData(txt(f, "proximo_em")) : null;
  if (txt(f, "proximo_em") && !proximo_em) return { erro: "A data do próximo passo não é válida." };
  return {
    nome,
    empresa: opc(f, "empresa"),
    cargo: opc(f, "cargo"),
    email,
    telemovel: opc(f, "telemovel"),
    localidade: opc(f, "localidade"),
    segmento,
    produto,
    canal,
    utilizadores,
    valor_setup: setup,
    valor_mensal: mensal,
    proximo_passo: opc(f, "proximo_passo"),
    proximo_em,
    motivo_perda: opc(f, "motivo_perda"),
    dono: opc(f, "dono"),
    notas: opc(f, "notas"),
  };
}

export async function criarLead(_: Resposta, f: FormData): Promise<Resposta> {
  const { s } = await exigirSocio();
  const { p } = await lerPlano(s);
  const c = camposLead(f, p);
  if ("erro" in c) return { erro: c.erro as string };
  const estado = (txt(f, "estado") || "novo") as EstadoLead;
  if (!(estado in ROTULO_ESTADO_LEAD)) return { erro: "Estado inválido." };
  const marcas = marcasDeEtapa({ contactado_em: null, conversa_em: null, proposta_em: null, fechado_em: null }, estado, hojeLisboa());
  const { data, error } = await s.from("leads").insert({ ...c, estado, ...marcas }).select("id").single();
  if (error) return erroDe(error)!;
  atualizar();
  if (txt(f, "abrir") === "1" && data) redirect(`/comercial/leads/${data.id}`);
  return { ok: true, aviso: "Lead guardado." };
}

export async function guardarLead(_: Resposta, f: FormData): Promise<Resposta> {
  const { s } = await exigirSocio();
  const c = camposLead(f, null);
  if ("erro" in c) return { erro: c.erro as string };
  const id = txt(f, "id");
  const { data: atual } = await s.from("leads").select("*").eq("id", id).maybeSingle();
  if (!atual) return { erro: "Este lead já não existe." };
  const estado = (txt(f, "estado") || atual.estado) as EstadoLead;
  if (!(estado in ROTULO_ESTADO_LEAD)) return { erro: "Estado inválido." };
  const marcas = estado !== atual.estado ? marcasDeEtapa(atual as Lead, estado, hojeLisboa()) : {};
  const { error } = await s
    .from("leads")
    .update({ ...c, estado, ...marcas })
    .eq("id", id);
  if (error) return erroDe(error)!;
  atualizar();
  return { ok: true, aviso: "Guardado." };
}

/** Botões rápidos de etapa (Contactado, Conversa, Proposta, Ganho, Perdido). */
export async function mudarEtapa(f: FormData) {
  const { s } = await exigirSocio();
  const id = txt(f, "id");
  const estado = txt(f, "estado") as EstadoLead;
  if (!(estado in ROTULO_ESTADO_LEAD)) return;
  const { data: atual } = await s.from("leads").select("*").eq("id", id).maybeSingle();
  if (!atual || atual.estado === estado) return;
  const extra: Record<string, unknown> = {};
  // Um lead fechado deixa de ter próximo passo.
  if (estado === "ganho" || estado === "perdido") Object.assign(extra, { proximo_passo: null, proximo_em: null });
  await s
    .from("leads")
    .update({ estado, ...marcasDeEtapa(atual as Lead, estado, hojeLisboa()), ...extra })
    .eq("id", id);
  atualizar();
}

export async function apagarLead(f: FormData) {
  const { s } = await exigirSocio();
  const { error } = await s.from("leads").delete().eq("id", txt(f, "id"));
  if (!error) {
    atualizar();
    redirect("/comercial");
  }
}

/**
 * O lead ganho passa a cliente: cria (ou reaproveita) a ficha de cliente com o nome da empresa e um contrato ativo com o
 * produto e os valores do lead, a começar hoje. Se veio de um tester, o tester fica "passou a cliente".
 */
export async function passarACliente(f: FormData) {
  const { s } = await exigirSocio();
  const id = txt(f, "id");
  const { data: l } = await s.from("leads").select("*").eq("id", id).maybeSingle();
  if (!l) return;
  const lead = l as Lead;
  const hoje = hojeLisboa();
  let entidadeId = lead.entidade_id;
  if (!entidadeId) {
    const nome = lead.empresa || lead.nome;
    const { data: existente } = await s.from("entidades").select("id").eq("nome", nome).maybeSingle();
    if (existente) entidadeId = existente.id as string;
    else {
      const { data: nova, error } = await s.from("entidades").insert({ nome, email: lead.email, tipo: "cliente" }).select("id").single();
      if (error || !nova) return;
      entidadeId = nova.id as string;
    }
    if (lead.valor_setup || lead.valor_mensal) {
      const nomeContrato = lead.produto === "cockpit" ? `Cockpit, ${lead.utilizadores} ${lead.utilizadores === 1 ? "consultor" : "consultores"}` : null;
      await s.from("contratos").insert({
        entidade_id: entidadeId,
        produto: lead.produto,
        nome: nomeContrato,
        estado: "ativo",
        setup: lead.valor_setup,
        mensalidade: lead.valor_mensal,
        inicio: hoje,
        dia: Math.min(28, Number(hoje.slice(8, 10))),
        notas: "Criado a partir do funil comercial.",
      });
    }
  }
  await s
    .from("leads")
    .update({ estado: "ganho", entidade_id: entidadeId, proximo_passo: null, proximo_em: null, ...marcasDeEtapa(lead, "ganho", hoje) })
    .eq("id", id);
  if (lead.tester_id) await s.from("testers").update({ estado: "convertido", entidade_id: entidadeId }).eq("id", lead.tester_id);
  atualizar();
  redirect(`/contactos/${entidadeId}`);
}

/** Os testers do Cockpit ainda fora do funil entram como leads (canal "Tester do Cockpit"), com o próximo passo de conversão. */
export async function juntarTesters(): Promise<{ n: number; erro?: string }> {
  const { s } = await exigirSocio();
  const { p } = await lerPlano(s);
  const [{ data: testers, error: e1 }, { data: ja, error: e2 }] = await Promise.all([s.from("testers").select("*"), s.from("leads").select("tester_id").not("tester_id", "is", null)]);
  if (e1 || e2) return { n: 0, erro: erroDe(e1 ?? e2)?.erro };
  const dentro = new Set((ja ?? []).map((x) => x.tester_id as string));
  const estadoDe: Record<string, EstadoLead> = { convidado: "contactado", a_testar: "conversa", a_avaliar: "proposta", convertido: "ganho", desistiu: "perdido" };
  const hoje = hojeLisboa();
  const novos = (testers ?? [])
    .filter((t) => !dentro.has(t.id as string))
    .map((t) => {
      const estado = estadoDe[t.estado as string] ?? "conversa";
      const fim = t.fim as string;
      return {
        nome: t.nome,
        empresa: t.agencia,
        email: t.email,
        telemovel: t.telemovel,
        segmento: "consultor",
        produto: "cockpit",
        canal: "tester",
        estado,
        utilizadores: 1,
        valor_mensal: p.precos.cockpit.mensal,
        tester_id: t.id,
        entidade_id: t.entidade_id,
        proximo_passo: estado === "ganho" || estado === "perdido" ? null : "Conversa de fecho do teste: proposta do Cockpit",
        proximo_em: estado === "ganho" || estado === "perdido" ? null : fim < hoje ? hoje : fim,
        ...marcasDeEtapa({ contactado_em: null, conversa_em: null, proposta_em: null, fechado_em: null }, estado, (t.inicio as string) ?? hoje),
      };
    });
  if (!novos.length) return { n: 0 };
  const { error } = await s.from("leads").insert(novos);
  if (error) return { n: 0, erro: erroDe(error)?.erro };
  atualizar();
  return { n: novos.length };
}

// Investimento por canal ---------------------------------------------------------------------------------------------

export async function registarInvestimento(_: Resposta, f: FormData): Promise<Resposta> {
  const { s } = await exigirSocio();
  const mes = txt(f, "mes");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { erro: "Escolhe o mês." };
  const canal = txt(f, "canal");
  if (!CANAIS.includes(canal as Canal)) return { erro: "Escolhe o canal." };
  const valor = euros(f, "valor");
  if (!valor) return { erro: "Põe o valor gasto." };
  const { error } = await s.from("investimentos").insert({ mes: `${mes}-01`, canal, valor, notas: opc(f, "notas") });
  if (error) return erroDe(error)!;
  atualizar();
  return { ok: true, aviso: "Investimento registado." };
}

export async function apagarInvestimento(f: FormData) {
  const { s } = await exigirSocio();
  await s.from("investimentos").delete().eq("id", txt(f, "id"));
  atualizar();
}

// Plano -------------------------------------------------------------------------------------------------------------

/** Pressupostos do simulador (preços, custos, investimento por canal, metas). As mensagens ficam como estavam. */
export async function guardarPressupostos(_: Resposta, f: FormData): Promise<Resposta> {
  const { s } = await exigirSocio();
  const { p: atual } = await lerPlano(s);
  const inicio = txt(f, "inicio");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(inicio)) return { erro: "Escolhe o mês de início." };
  const novo: Pressupostos = { ...atual, inicio };
  for (const k of PRODUTOS_PLANO) {
    const [a, m, v] = [euros(f, `${k}_arranque`), euros(f, `${k}_mensal`), euros(f, `${k}_variavel`)];
    if (a === null || m === null || v === null) return { erro: "Os preços têm de ser números positivos." };
    novo.precos[k] = { arranque: a, mensal: m, variavel: v };
    const metas = [0, 1, 2].map((i) => Number(txt(f, `${k}_meta_${i}`) || "0"));
    if (metas.some((x) => !Number.isInteger(x) || x < 0)) return { erro: "As metas são números inteiros de clientes." };
    novo.metas[k] = metas as [number, number, number];
  }
  const churn = Number(txt(f, "churn").replace(",", ".") || "0");
  if (!Number.isFinite(churn) || churn < 0 || churn > 100) return { erro: "A saída mensal vai de 0 a 100%." };
  novo.churnCockpit = churn;
  const custos: Pressupostos["custosFixos"] = [];
  for (let i = 0; f.has(`custo_nome_${i}`); i++) {
    const nome = txt(f, `custo_nome_${i}`);
    const valor = euros(f, `custo_valor_${i}`);
    if (!nome) continue;
    if (valor === null) return { erro: `O valor de "${nome}" não é um número.` };
    custos.push({ nome, valor, nota: opc(f, `custo_nota_${i}`) ?? undefined });
  }
  novo.custosFixos = custos;
  const inv: Pressupostos["investimento"] = [];
  for (const c of CANAIS) {
    const v = euros(f, `inv_${c}`);
    if (v === null) return { erro: "O investimento por canal tem de ser um número." };
    if (v > 0) inv.push({ canal: c, valor: v });
  }
  novo.investimento = inv;
  novo.atividade = { contactos: Math.max(0, Math.round(Number(txt(f, "contactos") || "0"))), conversas: Math.max(0, Math.round(Number(txt(f, "conversas") || "0"))) };
  const { error } = await s.from("plano_comercial").upsert({ id: 1, pressupostos: novo, atualizado_em: new Date().toISOString() });
  if (error) return erroDe(error)!;
  atualizar();
  return { ok: true, aviso: "Simulador guardado." };
}

export async function guardarTextoPlano(_: Resposta, f: FormData): Promise<Resposta> {
  const { s } = await exigirSocio();
  const texto = String(f.get("texto") ?? "");
  if (texto.length > 200_000) return { erro: "O texto é demasiado longo." };
  const { error } = await s.from("plano_comercial").upsert({ id: 1, texto, atualizado_em: new Date().toISOString() });
  if (error) return erroDe(error)!;
  atualizar();
  redirect("/comercial?ver=plano");
}

export async function guardarMensagens(_: Resposta, f: FormData): Promise<Resposta> {
  const { s } = await exigirSocio();
  const { p } = await lerPlano(s);
  const mensagens: Mensagem[] = [];
  for (let i = 0; f.has(`msg_titulo_${i}`); i++) {
    const titulo = txt(f, `msg_titulo_${i}`);
    const corpo = String(f.get(`msg_texto_${i}`) ?? "").trim();
    if (titulo && corpo) mensagens.push({ titulo, canal: txt(f, `msg_canal_${i}`), texto: corpo });
  }
  const { error } = await s.from("plano_comercial").upsert({ id: 1, pressupostos: { ...p, mensagens }, atualizado_em: new Date().toISOString() });
  if (error) return erroDe(error)!;
  atualizar();
  return { ok: true, aviso: "Mensagens guardadas." };
}
