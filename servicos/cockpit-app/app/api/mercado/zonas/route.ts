import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { configSb, listaClientes, modoVariosClientes } from "@/lib/clientes";

// Zonas onde há compradores a procurar e não chega nenhum alerta dos portais há 14 dias. Chamada pela rotina do Gmail
// (integracoes/alertas-gmail.gs), que avisa por email que falta guardar uma pesquisa. Só nomes de zonas e contagens.
//
// Pedido: POST com "Authorization: Bearer <MERCADO_SEGREDO>".
// Resposta: { zonas: [{ distrito, concelho, compradores, empresas }], portais_parados: [{ portal, ultimo_em }] | null }.
export async function POST(req: NextRequest) {
  const segredo = process.env.MERCADO_SEGREDO;
  if (!segredo) return NextResponse.json({ erro: "Recolha não configurada (falta MERCADO_SEGREDO)." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${segredo}`) return NextResponse.json({ erro: "Sem acesso." }, { status: 401 });

  const projetos = modoVariosClientes() ? listaClientes().map((c) => ({ url: c.url, anon: c.anon })) : [configSb(null)].filter((c) => !!c);
  const porZona = new Map<string, { distrito: string; concelho: string | null; compradores: number; empresas: number }>();
  let portais: Map<string, string> | null = new Map();
  for (const p of projetos) {
    const sb = createClient(p!.url, p!.anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await sb.rpc("mercado_zonas_sem_alertas", { p_segredo: segredo });
    if (error) return NextResponse.json({ erro: "Não foi possível ver as zonas.", detalhe: error.message }, { status: 502 });
    for (const z of (data ?? []) as { distrito: string; concelho: string | null; compradores: number; empresas: number }[]) {
      const chave = `${z.distrito}|${z.concelho ?? ""}`;
      const antes = porZona.get(chave);
      porZona.set(chave, antes ? { ...antes, compradores: antes.compradores + z.compradores, empresas: antes.empresas + z.empresas } : z);
    }
    // Portais que mandavam alertas e se calaram há mais de 36 horas (migration_particulares.sql). Sem a função ainda
    // instalada, devolve null e o aviso das zonas continua a funcionar.
    const pp = await sb.rpc("mercado_portais_parados", { p_segredo: segredo, p_horas: 36 });
    if (pp.error) portais = null;
    else if (portais) {
      for (const x of (pp.data ?? []) as { portal: string; ultimo_em: string }[]) {
        const antes = portais.get(x.portal);
        if (!antes || antes < x.ultimo_em) portais.set(x.portal, x.ultimo_em);
      }
    }
  }
  return NextResponse.json({
    zonas: [...porZona.values()].sort((a, b) => b.compradores - a.compradores),
    portais_parados: portais ? [...portais].map(([portal, ultimo_em]) => ({ portal, ultimo_em })) : null,
  });
}
