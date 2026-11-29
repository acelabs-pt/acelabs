"use server";

import { revalidatePath } from "next/cache";
import { exigirSocio } from "@/lib/sessao";
import { paraCentimos } from "@/lib/dinheiro";
import { lerData } from "@/lib/extrato";
import { hojeLisboa } from "@/lib/texto";
import { CANAIS, ROTULO_ESTADO_LEAD, ROTULO_SEGMENTO, marcasDeEtapa, type Canal, type EstadoLead, type Lead } from "@/lib/comercial";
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
  if (e.message.includes("does not exist") || e.message.includes("schema cache")) return { erro: "Falta correr o SQL das leads (supabase/migration_comercial.sql)." };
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

// Leads -------------------------------------------------------------------------------------------------------------

function camposLead(f: FormData): { erro: string } | Record<string, unknown> {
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
  const setup = euros(f, "valor_setup");
  const mensal = euros(f, "valor_mensal");
  if (setup === null || mensal === null) return { erro: "Os valores têm de ser números positivos." };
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
  const c = camposLead(f);
  if ("erro" in c) return { erro: c.erro as string };
  const estado = (txt(f, "estado") || "novo") as EstadoLead;
  if (!(estado in ROTULO_ESTADO_LEAD)) return { erro: "Estado inválido." };
  const marcas = marcasDeEtapa({ contactado_em: null, conversa_em: null, proposta_em: null, fechado_em: null }, estado, hojeLisboa());
  const { error } = await s.from("leads").insert({ ...c, estado, ...marcas })
  if (error) return erroDe(error)!;
  atualizar();
  return { ok: true, aviso: "Lead guardado." };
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
