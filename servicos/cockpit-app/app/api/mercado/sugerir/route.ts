import { NextRequest, NextResponse } from "next/server";
import { sbUserServer } from "@/lib/supabase-server";
import { avaliarImoveis } from "@/lib/mercado-ia";
import type { ImovelMercado } from "@/lib/mercado";
import { anunciosDasZonas, desvios, escolherQuase, MAXIMO_QUASE, POUCOS } from "@/lib/mercado-quase";
import type { PerfilComprador, Zona } from "@/lib/oportunidades";

// Imóveis do mercado para um comprador, com a sessão do agente (a RLS garante que só toca na sua empresa):
// 1) mercado_sugerir (SQL) cruza o comprador com a base partilhada pelas regras do Cockpit e grava as sugestões novas;
// 2) com menos de 5 anúncios certos, junta os quase certos (lib/mercado-quase.ts), identificados no ecrã e sem avisos;
// 3) a IA dá nota às sugestões ainda sem nota (primeiro as certas).
export const maxDuration = 60;

const MAXIMO = 12; // sugestões avaliadas de cada vez (as mais recentes); as outras ficam para a próxima abertura

export async function POST(req: NextRequest) {
  const { compradorId } = (await req.json().catch(() => ({}))) as { compradorId?: string };
  if (!compradorId) return NextResponse.json({ erro: "Falta o comprador." }, { status: 400 });
  const sb = await sbUserServer();

  const [{ data: c }, { data: linhasZonas }] = await Promise.all([
    sb.from("compradores").select("id, tipo_imovel, tipologia_minima, expectativa_valor, orcamentos, contactos(observacoes)").eq("id", compradorId).maybeSingle(),
    sb.from("comprador_zonas").select("distrito, concelho, freguesia").eq("comprador_id", compradorId),
  ]);
  if (!c) return NextResponse.json({ erro: "Comprador não encontrado." }, { status: 404 });
  const perfil = c as unknown as PerfilComprador;
  const zonas = (linhasZonas ?? []) as Zona[];
  if (!zonas.length) return NextResponse.json({ novas: 0, aviso: "Sem zonas definidas: indica onde procura para eu poder sugerir." });

  const { data: novas, error } = await sb.rpc("mercado_sugerir", { p_comprador: compradorId });
  if (error) return NextResponse.json({ erro: "Não foi possível procurar agora." }, { status: 500 });

  type Linha = { id: string; imovel_id: string; estado: string; nota: number | null; imoveis_mercado: ImovelMercado | null };
  const ler = async () => {
    const { data } = await sb.from("sugestoes_mercado").select("id, imovel_id, estado, nota, imoveis_mercado(*)").eq("comprador_id", compradorId).order("created_at", { ascending: false }).limit(1000);
    return (data ?? []) as unknown as Linha[];
  };
  const falhas = (s: Linha) => (s.imoveis_mercado ? desvios(perfil, zonas, s.imoveis_mercado) : null);

  let todas = await ler();
  const vivas = todas.filter((s) => s.estado !== "descartada" && s.imoveis_mercado && s.imoveis_mercado.ativo !== false);
  const certas = vivas.filter((s) => falhas(s)?.length === 0).length;
  const quase = vivas.filter((s) => falhas(s)?.length).length;
  let alargadas = 0;
  if (certas < POUCOS && quase < MAXIMO_QUASE) {
    const mercado = await anunciosDasZonas(sb, zonas);
    const juntar = escolherQuase(perfil, zonas, mercado, new Set(todas.map((s) => s.imovel_id)), MAXIMO_QUASE - quase);
    if (juntar.length) {
      // avisada: os quase certos não geram aviso no telemóvel, só aparecem quando se abre
      const { error: e } = await sb
        .from("sugestoes_mercado")
        .upsert(juntar.map((i) => ({ comprador_id: compradorId, imovel_id: i.id, avisada: true })), { onConflict: "comprador_id,imovel_id", ignoreDuplicates: true });
      if (!e) {
        alargadas = juntar.length;
        todas = await ler();
      }
    }
  }

  // a avaliar: sem nota e que ainda servem; primeiro as certas
  const lista = todas
    .filter((s) => s.nota == null && s.estado !== "descartada" && falhas(s) !== null)
    .sort((a, b) => falhas(a)!.length - falhas(b)!.length)
    .slice(0, MAXIMO);
  if (!lista.length) return NextResponse.json({ novas: Number(novas ?? 0), alargadas, avaliadas: 0 });

  // o que o agente já pôs de parte para este comprador, e porquê (os últimos 15)
  const { data: postos } = await sb
    .from("sugestoes_mercado")
    .select("motivo_descarte, imoveis_mercado(titulo, preco, tipologia, concelho)")
    .eq("comprador_id", compradorId)
    .eq("estado", "descartada")
    .not("motivo_descarte", "is", null)
    .order("created_at", { ascending: false })
    .limit(15);
  const descartados = ((postos ?? []) as unknown as { motivo_descarte: string; imoveis_mercado: Pick<ImovelMercado, "titulo" | "preco" | "tipologia" | "concelho"> | null }[])
    .filter((p) => p.imoveis_mercado)
    .map((p) => `- ${p.imoveis_mercado!.titulo ?? "imóvel"} (${[p.imoveis_mercado!.preco ? p.imoveis_mercado!.preco + " EUR" : null, p.imoveis_mercado!.tipologia, p.imoveis_mercado!.concelho].filter(Boolean).join(", ")}): ${p.motivo_descarte}`)
    .join("\n");

  const contacto = c.contactos as unknown as { observacoes: string | null };
  const fora = new Map(lista.flatMap((s) => (falhas(s)!.length ? [[s.imoveis_mercado!.id, falhas(s)!.join(", ")] as const] : [])));
  const avaliacoes = await avaliarImoveis(contacto.observacoes ?? "", lista.map((s) => s.imoveis_mercado!), fora, descartados);
  if (!avaliacoes) return NextResponse.json({ novas: Number(novas ?? 0), alargadas, avaliadas: 0, ia: false });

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
  return NextResponse.json({ novas: Number(novas ?? 0), alargadas, avaliadas, ia: true });
}
