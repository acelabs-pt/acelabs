import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { dePesquisaDeParticulares, lerAlerta, portalDoRemetente } from "@/lib/mercado";
import { lerComIA } from "@/lib/mercado-ia";
import { configSb, listaClientes, modoVariosClientes } from "@/lib/clientes";

// Recebe um email de alerta de um portal (enviado pela rotina do Gmail, integracoes/alertas-gmail.gs), lê os anúncios e
// grava-os na base partilhada imoveis_mercado. A escrita é feita pela função mercado_registar com a chave PÚBLICA e o
// segredo da recolha: a service_role nunca vem para a Vercel. A função cria logo as sugestões para os compradores de
// todas as empresas a quem o imóvel serve.
//
// Pedido: POST com "Authorization: Bearer <MERCADO_SEGREDO>" e JSON { html, de?, assunto?, portal? }.
export const maxDuration = 60;

const LOTE = 300; // o máximo que mercado_registar aceita de uma vez

/** Os projetos Supabase onde gravar: o do Cockpit (modo normal) ou cada cliente da lista (modo de vários clientes). */
function projetos(): { url: string; anon: string }[] {
  if (modoVariosClientes()) return listaClientes().map((c) => ({ url: c.url, anon: c.anon }));
  const cfg = configSb(null);
  return cfg ? [cfg] : [];
}

export async function POST(req: NextRequest) {
  const segredo = process.env.MERCADO_SEGREDO;
  if (!segredo) return NextResponse.json({ erro: "Recolha não configurada (falta MERCADO_SEGREDO)." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${segredo}`) return NextResponse.json({ erro: "Sem acesso." }, { status: 401 });

  const corpo = (await req.json().catch(() => ({}))) as { html?: string; de?: string; assunto?: string; portal?: string };
  if (!corpo.html) return NextResponse.json({ erro: "Falta o html do email." }, { status: 400 });
  const portal = (corpo.portal || portalDoRemetente(corpo.de ?? "") || "").toLowerCase();
  if (!/^[a-z0-9-]{2,30}$/.test(portal)) return NextResponse.json({ erro: "Não sei de que portal é este email.", de: corpo.de ?? null }, { status: 422 });
  const assunto = (corpo.assunto ?? "").slice(0, 300);

  // 1. Leitura pelas regras conhecidas; se não der nada (formato novo), pela IA
  let anuncios = lerAlerta(corpo.html, portal, assunto);
  let ia = false;
  if (!anuncios.length) {
    anuncios = await lerComIA(corpo.html, portal, assunto);
    ia = anuncios.length > 0;
  }
  if (!anuncios.length) return NextResponse.json({ portal, lidos: 0, novos: 0, descidas: 0, sugestoes: 0, aviso: "Não encontrei anúncios neste email." });

  // Email de uma pesquisa guardada "Particulares ..." (filtro de anunciante particular no portal): tudo o que traz é particular.
  const particulares = dePesquisaDeParticulares(assunto);
  if (particulares) anuncios = anuncios.map((a) => ({ ...a, anunciante: "particular" as const }));

  // 2. Gravar (por lotes) em cada projeto
  const total = { lidos: 0, novos: 0, descidas: 0, sugestoes: 0 };
  const erros: string[] = [];
  for (const p of projetos()) {
    const sb = createClient(p.url, p.anon, { auth: { persistSession: false, autoRefreshToken: false } });
    let gravou = false;
    for (let i = 0; i < anuncios.length; i += LOTE) {
      const { data, error } = await sb.rpc("mercado_registar", { p_segredo: segredo, p_portal: portal, p_anuncios: anuncios.slice(i, i + LOTE) });
      if (error) {
        erros.push(error.message);
        break;
      }
      gravou = true;
      const r = data as typeof total;
      for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += Number(r?.[k] ?? 0);
    }
    // O registo não muda o anunciante de um anúncio que já existia: marca-o à parte (migration_particulares.sql).
    // Se a função ainda não existir no projeto, a recolha não falha por isso: fica só o aviso.
    if (particulares && gravou) {
      const { error } = await sb.rpc("mercado_marcar_particulares", { p_segredo: segredo, p_portal: portal, p_ids: anuncios.map((a) => a.id_portal) });
      if (error) erros.push(`particulares: ${error.message}`);
    }
  }
  if (erros.length && !total.lidos) {
    console.error("[mercado] recolha falhou:", erros.join(" | "));
    return NextResponse.json({ erro: "Não foi possível gravar os anúncios.", detalhe: erros[0] }, { status: 502 });
  }
  return NextResponse.json({ portal, ia, ...total, ...(erros.length ? { avisos: erros } : {}) });
}
