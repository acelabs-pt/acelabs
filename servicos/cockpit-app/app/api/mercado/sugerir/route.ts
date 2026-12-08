import { NextRequest, NextResponse } from "next/server";
import { sbUserServer } from "@/lib/supabase-server";
import { avaliarImoveis } from "@/lib/mercado-ia";
import type { ImovelMercado } from "@/lib/mercado";

// Imóveis do mercado para um comprador, com a sessão do agente (a RLS garante que só toca na sua empresa):
// 1) mercado_sugerir (SQL) cruza o comprador com a base partilhada pelas regras do Cockpit e grava as sugestões novas;
// 2) a IA dá nota às sugestões ainda sem nota (as novas desta procura e as que a recolha criou entretanto).
export const maxDuration = 60;

const MAXIMO = 12; // sugestões avaliadas de cada vez (as mais recentes); as outras ficam para a próxima abertura

export async function POST(req: NextRequest) {
  const { compradorId } = (await req.json().catch(() => ({}))) as { compradorId?: string };
  if (!compradorId) return NextResponse.json({ erro: "Falta o comprador." }, { status: 400 });
  const sb = await sbUserServer();

  const [{ data: c }, { count: zonas }] = await Promise.all([
    sb.from("compradores").select("id, contactos(observacoes)").eq("id", compradorId).maybeSingle(),
    sb.from("comprador_zonas").select("id", { count: "exact", head: true }).eq("comprador_id", compradorId),
  ]);
  if (!c) return NextResponse.json({ erro: "Comprador não encontrado." }, { status: 404 });
  if (!zonas) return NextResponse.json({ novas: 0, aviso: "Sem zonas definidas: indica onde procura para eu poder sugerir." });

  const { data: novas, error } = await sb.rpc("mercado_sugerir", { p_comprador: compradorId });
  if (error) return NextResponse.json({ erro: "Não foi possível procurar agora." }, { status: 500 });

  const { data: porAvaliar } = await sb
    .from("sugestoes_mercado")
    .select("id, imoveis_mercado(*)")
    .eq("comprador_id", compradorId)
    .is("nota", null)
    .neq("estado", "descartada")
    .order("created_at", { ascending: false })
    .limit(MAXIMO);
  const lista = ((porAvaliar ?? []) as unknown as { id: string; imoveis_mercado: ImovelMercado | null }[]).filter((s) => s.imoveis_mercado);
  if (!lista.length) return NextResponse.json({ novas: Number(novas ?? 0), avaliadas: 0 });

  const contacto = c.contactos as unknown as { observacoes: string | null };
  const avaliacoes = await avaliarImoveis(contacto.observacoes ?? "", lista.map((s) => s.imoveis_mercado!));
  if (!avaliacoes) return NextResponse.json({ novas: Number(novas ?? 0), avaliadas: 0, ia: false });

  const porImovel = new Map(avaliacoes.map((a) => [a.id, a]));
  let avaliadas = 0;
  for (const s of lista) {
    const a = porImovel.get(s.imoveis_mercado!.id);
    if (!a) continue;
    const { error: e } = await sb
      .from("sugestoes_mercado")
      .update({ nota: Math.max(0, Math.min(10, Math.round(a.nota))), porque: a.porque.slice(0, 300), confirmar: a.confirmar.slice(0, 300) || null })
      .eq("id", s.id)
      .is("nota", null); // outra procura ao mesmo tempo já avaliou: fica a dela
    if (!e) avaliadas++;
  }
  return NextResponse.json({ novas: Number(novas ?? 0), avaliadas, ia: true });
}
