// Quando um comprador tem poucos anúncios, junta-se os "quase certos": falham UMA coisa (outra freguesia do mesmo
// concelho, até 20% acima do orçamento, ou um quarto a menos dentro do orçamento) e aparecem sempre identificados.
// O concelho e o tipo de imóvel nunca se alargam. Serve também para esconder sugestões antigas que deixaram de servir
// depois de se mudarem os critérios.
import { TIPOLOGIAS } from "@/lib/comprador";
import { corresponde, type PerfilComprador, type Zona } from "@/lib/oportunidades";
import { juntarRepetidos, type ImovelMercado } from "@/lib/mercado";
import { todas } from "@/lib/todas";

export const POUCOS = 5; // com menos anúncios certos do que isto, alarga-se
export const MAXIMO_QUASE = 12;
export const MARGEM_QUASE = 0.2;

export type Criterios = Pick<ImovelMercado, "tipo_imovel" | "tipologia" | "distrito" | "concelho" | "freguesia" | "preco">;

/** [] = serve; ["..."] = quase, com o que falha; null = não serve. */
export function desvios(perfil: PerfilComprador, zonas: Zona[], i: Criterios): string[] | null {
  const imovel = { ...i, valor: i.preco };
  if (corresponde(perfil, zonas, imovel)) return [];
  if (zonas.some((z) => z.freguesia) && corresponde(perfil, zonas.map((z) => ({ ...z, freguesia: null })), imovel)) return ["Noutra freguesia"];
  const linha = i.tipologia ? (perfil.orcamentos ?? []).find((o) => o.tipologia === i.tipologia) : undefined;
  const maximo = Number(linha?.valor || perfil.expectativa_valor || 0);
  if (maximo && i.preco && i.preco <= maximo * (1 + MARGEM_QUASE) && corresponde(perfil, zonas, { ...imovel, valor: maximo }))
    return [`${Math.round((i.preco / maximo - 1) * 100)}% acima do orçamento`];
  const minimo = TIPOLOGIAS.indexOf(perfil.tipologia_minima ?? "");
  if (minimo > 0 && i.tipologia === TIPOLOGIAS[minimo - 1] && (!maximo || !i.preco || i.preco <= maximo) && corresponde({ ...perfil, tipologia_minima: i.tipologia }, zonas, imovel))
    return [`${i.tipologia} em vez de ${perfil.tipologia_minima}`];
  return null;
}

/** Os quase certos a juntar: sem repetidos, os mais recentes primeiro, a revezar entre os três motivos. */
export function escolherQuase<T extends ImovelMercado>(perfil: PerfilComprador, zonas: Zona[], mercado: T[], jaSugeridos: Set<string>, quantos = MAXIMO_QUASE): T[] {
  const grupos = new Map<string, { imoveis_mercado: T }[]>();
  const ordenado = [...mercado].sort((a, b) => b.primeiro_visto.localeCompare(a.primeiro_visto) || (a.preco ?? Infinity) - (b.preco ?? Infinity));
  for (const i of ordenado) {
    if (jaSugeridos.has(i.id)) continue;
    const falha = desvios(perfil, zonas, i);
    if (!falha?.length) continue;
    const motivo = falha[0].includes("orçamento") ? "preco" : falha[0].startsWith("Noutra") ? "freguesia" : "tipologia";
    grupos.set(motivo, [...(grupos.get(motivo) ?? []), { imoveis_mercado: i }]);
  }
  const filas = ["freguesia", "preco", "tipologia"].map((m) => juntarRepetidos(grupos.get(m) ?? []));
  const saida: T[] = [];
  for (let volta = 0; saida.length < quantos && filas.some((f) => f.length > volta); volta++)
    for (const f of filas) if (f[volta] && saida.length < quantos) saida.push(f[volta].imoveis_mercado);
  return saida;
}

/** Os anúncios ativos dos concelhos (ou distritos inteiros) onde o comprador procura. `sb` é um cliente do Supabase. */
export async function anunciosDasZonas(sb: any, zonas: Zona[]): Promise<ImovelMercado[]> {
  const limite = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  const inteiros = new Set(zonas.filter((z) => !z.concelho).map((z) => z.distrito));
  const concelhos = [...new Set(zonas.filter((z) => z.concelho && !inteiros.has(z.distrito)).map((z) => z.concelho as string))];
  const pedir = (coluna: "concelho" | "distrito", valores: string[]) =>
    valores.length
      ? todas<ImovelMercado>((de, ate) => sb.from("imoveis_mercado").select("*").eq("ativo", true).gte("ultimo_visto", limite).in(coluna, valores).order("id").range(de, ate))
      : Promise.resolve({ data: [] as ImovelMercado[], error: null });
  const [a, b] = await Promise.all([pedir("concelho", concelhos), pedir("distrito", [...inteiros])]);
  return [...a.data, ...b.data];
}
