// Vendas particulares na zona do agente: anúncios de particulares (imoveis_mercado.anunciante = 'particular') nos concelhos onde
// ele tem compradores ou proprietários, para os adicionar aos Proprietários com um toque ou ignorar. A decisão fica em
// particulares_decisoes (por empresa, migration_particulares.sql) e o anúncio não volta a aparecer.
// As regras são funções puras (testes/unidade-mercado.ts); carregarParticulares e as ações usam o Supabase do browser.
import type { ImovelMercado } from "@/lib/mercado";

export type Particular = ImovelMercado & { anunciante: string | null };
export type ZonaAgente = { distrito: string; concelho: string | null };

const PAGINA = 1000;
export const MAX_PARTICULARES = 200;

/** As zonas do agente, sem repetidos: um distrito inteiro (concelho null) cobre os concelhos desse distrito. */
export function zonasUnicas(lista: { distrito: string | null; concelho: string | null }[]): ZonaAgente[] {
  const inteiros = new Set(lista.filter((z) => z.distrito && !z.concelho).map((z) => z.distrito as string));
  const vistos = new Set<string>();
  const saida: ZonaAgente[] = [];
  for (const z of lista) {
    if (!z.distrito) continue;
    const concelho = inteiros.has(z.distrito) ? null : z.concelho;
    const chave = `${z.distrito}|${concelho ?? ""}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push({ distrito: z.distrito, concelho });
  }
  return saida;
}

/** O anúncio fica numa das zonas do agente? */
export function naZona(i: Pick<ImovelMercado, "distrito" | "concelho">, zonas: ZonaAgente[]): boolean {
  return zonas.some((z) => z.distrito === i.distrito && (!z.concelho || z.concelho === i.concelho));
}

const semBarra = (l: string) => l.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();

/**
 * Os particulares a mostrar: na zona, ainda sem decisão desta empresa e que não estão já nos Proprietários (mesmo link).
 * Os mais recentes primeiro; os que baixaram de preço sobem para o topo.
 */
export function escolherParticulares(lista: Particular[], zonas: ZonaAgente[], decididos: Set<string>, links: string[]): Particular[] {
  const jaNoCrm = new Set(links.filter(Boolean).map(semBarra));
  const vistos = new Set<string>();
  return lista
    .filter((i) => {
      if (i.anunciante !== "particular" || decididos.has(i.id) || vistos.has(i.id) || !naZona(i, zonas) || jaNoCrm.has(semBarra(i.link))) return false;
      vistos.add(i.id);
      return true;
    })
    .sort((a, b) => Number(baixou(b)) - Number(baixou(a)) || b.primeiro_visto.localeCompare(a.primeiro_visto))
    .slice(0, MAX_PARTICULARES);
}

export const baixou = (i: Pick<ImovelMercado, "preco" | "preco_anterior">) => i.preco != null && i.preco_anterior != null && i.preco < i.preco_anterior;

const PORTAL: Record<string, string> = {
  idealista: "Idealista", imovirtual: "Imovirtual", supercasa: "Supercasa", casasapo: "Casa Sapo", olx: "OLX", custojusto: "CustoJusto", casafari: "Casafari",
};
export const nomePortal = (p: string) => PORTAL[p] ?? p;

/** Nome provisório do contacto, para o agente corrigir depois do primeiro contacto: "Particular - T2 Braga". */
export function nomeDoParticular(i: Pick<ImovelMercado, "tipologia" | "tipo_imovel" | "concelho" | "distrito">): string {
  const o_que = i.tipologia || i.tipo_imovel || "Imóvel";
  const onde = i.concelho || i.distrito || "";
  return `Particular - ${o_que}${onde ? ` ${onde}` : ""}`;
}

/** O contacto e o proprietário (em "lead") que nascem de um anúncio. */
export function paraProprietarioDoAnuncio(i: Particular) {
  return {
    contacto: {
      nome: nomeDoParticular(i),
      telemovel: null,
      email: null,
      canal_origem: nomePortal(i.portal),
      observacoes: `Venda particular vista no ${nomePortal(i.portal)}${i.titulo ? `: ${i.titulo}` : ""}.`,
    },
    proprietario: {
      link_imovel: i.link,
      tipo_imovel: i.tipo_imovel,
      tipologia: i.tipologia,
      distrito: i.distrito,
      concelho: i.concelho,
      freguesia: i.freguesia,
      valor: i.preco,
    },
  };
}

async function todas<T>(pedir: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const saida: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await pedir(de, de + PAGINA - 1);
    if (error) throw new Error("leitura");
    saida.push(...(data ?? []));
    if (!data || data.length < PAGINA) return saida;
  }
}

/** Lê tudo o que o bloco precisa. `sb` é o cliente do browser (a RLS dá só os dados desta empresa). null se não houver zonas. */
export async function carregarParticulares(sb: any): Promise<Particular[] | null> {
  const [zc, pr, dec] = await Promise.all([
    todas<{ distrito: string | null; concelho: string | null }>((de, ate) => sb.from("comprador_zonas").select("distrito, concelho").order("id").range(de, ate)),
    todas<{ distrito: string | null; concelho: string | null; link_imovel: string | null }>((de, ate) =>
      sb.from("proprietarios").select("distrito, concelho, link_imovel").order("id").range(de, ate)
    ),
    todas<{ imovel_id: string }>((de, ate) => sb.from("particulares_decisoes").select("imovel_id").order("id").range(de, ate)),
  ]);
  const zonas = zonasUnicas([...zc, ...pr]);
  if (!zonas.length) return null;
  const distritos = [...new Set(zonas.map((z) => z.distrito))];
  const { data, error } = await sb
    .from("imoveis_mercado")
    .select("*")
    .eq("ativo", true)
    .eq("anunciante", "particular")
    .in("distrito", distritos)
    .order("primeiro_visto", { ascending: false })
    .limit(1000);
  if (error) throw new Error("leitura");
  return escolherParticulares((data ?? []) as Particular[], zonas, new Set(dec.map((d) => d.imovel_id)), pr.map((p) => p.link_imovel ?? ""));
}

/** Adiciona aos Proprietários: contacto, proprietário em "lead" e a decisão. Se um passo falhar, desfaz os anteriores. */
export async function adicionarParticular(sb: any, i: Particular): Promise<string> {
  const { contacto, proprietario } = paraProprietarioDoAnuncio(i);
  const c = await sb.from("contactos").insert(contacto).select("id").single();
  if (c.error || !c.data) throw new Error("Não foi possível criar o contacto.");
  const p = await sb.from("proprietarios").insert({ contacto_id: c.data.id, ...proprietario }).select("id").single();
  if (p.error || !p.data) {
    await sb.from("contactos").delete().eq("id", c.data.id);
    throw new Error("Não foi possível criar o proprietário.");
  }
  const d = await sb.from("particulares_decisoes").insert({ imovel_id: i.id, decisao: "adicionado", proprietario_id: p.data.id });
  if (d.error) {
    await sb.from("contactos").delete().eq("id", c.data.id); // apaga o proprietário em cascata
    throw new Error("Não foi possível guardar a decisão.");
  }
  return p.data.id as string;
}

export async function ignorarParticular(sb: any, imovelId: string): Promise<void> {
  const { error } = await sb.from("particulares_decisoes").insert({ imovel_id: imovelId, decisao: "ignorado" });
  if (error) throw new Error("Não foi possível ignorar.");
}

export async function desfazerIgnorar(sb: any, imovelId: string): Promise<void> {
  await sb.from("particulares_decisoes").delete().eq("imovel_id", imovelId).eq("decisao", "ignorado");
}
