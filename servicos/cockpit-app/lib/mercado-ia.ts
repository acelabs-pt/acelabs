// Imóveis do mercado com IA (só no servidor: usa ANTHROPIC_API_KEY).
// 1. lerComIA: lê anúncios de emails de alerta num formato que lib/mercado.ts ainda não conhece (Casafari, Imovirtual...).
// 2. avaliarImoveis: dá a cada imóvel uma nota de 0 a 10 para um comprador, com o porquê e o que falta confirmar.
// O mesmo modelo do CPCV (Haiku), com esforço baixo: são tarefas curtas e repetidas, o custo por chamada conta.
// Só se importa a partir de rotas /api (nunca de componentes "use client").
import Anthropic from "@anthropic-ai/sdk";
import { normalizarAnuncio, textoComLinks, type AnuncioLido, type ImovelMercado } from "@/lib/mercado";

const MODELO = "claude-haiku-5-5";
const MAXIMO_TEXTO = 120_000; // um email de alerta tem muito menos; acima disto não é um alerta

function texto(r: Anthropic.Message): string | null {
  if (r.stop_reason === "refusal" || r.stop_reason === "max_tokens") return null;
  return r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

// ---------------------------------------------------------------------------
// 1. Ler anúncios de um formato desconhecido
// ---------------------------------------------------------------------------
const ESQUEMA_ANUNCIOS = {
  type: "object",
  properties: {
    anuncios: {
      type: "array",
      items: {
        type: "object",
        properties: {
          link: { type: "string" },
          titulo: { type: "string" },
          preco: { type: ["number", "null"] },
          tipologia: { type: ["string", "null"] },
          area_m2: { type: ["number", "null"] },
          localizacao: { type: ["string", "null"] },
          foto: { type: ["string", "null"] },
          particular: { type: "boolean" },
          descricao: { type: ["string", "null"] },
        },
        required: ["link", "titulo", "preco", "tipologia", "area_m2", "localizacao", "foto", "particular", "descricao"],
        additionalProperties: false,
      },
    },
  },
  required: ["anuncios"],
  additionalProperties: false,
} as const;

type AnuncioIA = { link: string; titulo: string; preco: number | null; tipologia: string | null; area_m2: number | null; localizacao: string | null; foto: string | null; particular: boolean; descricao: string | null };

export async function lerComIA(html: string, portal: string, contexto = ""): Promise<AnuncioLido[]> {
  if (!process.env.ANTHROPIC_API_KEY) return [];
  const corpo = textoComLinks(html);
  if (!corpo.includes("€") || corpo.length > MAXIMO_TEXTO) return [];
  try {
    const r = await new Anthropic().messages.create({
      model: MODELO,
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA_ANUNCIOS } },
      messages: [
        {
          role: "user",
          content: `Este é o texto de um email de alertas de imóveis à venda em Portugal (portal: ${portal}). Os links aparecem como [link: ...] e as fotos como [foto: ...].
Extrai cada anúncio de imóvel que lá aparece, uma vez cada:
- link: o endereço do anúncio no portal, copiado tal como está no texto (não inventes nem completes endereços);
- titulo, preço em euros (só o número, sem o preço por m²), tipologia (T0, T1, ... ou V3 para moradias), área em m²;
- localizacao: freguesia, concelho ou zona, como aparece;
- foto: o endereço da fotografia do anúncio, se houver;
- particular: true só se o anúncio disser que é de um particular;
- descricao: as características que aparecem (andar, elevador, garagem, estado), numa frase curta.
Ignora links de conta, de definições, de redes sociais e de publicidade. Se não houver anúncios, devolve a lista vazia.
${contexto ? `Assunto do email: ${contexto}\n` : ""}
<email>
${corpo}
</email>`,
        },
      ],
    });
    const t = texto(r);
    if (!t) return [];
    const { anuncios } = JSON.parse(t) as { anuncios: AnuncioIA[] };
    // só links que estão mesmo no email (a IA não inventa endereços)
    return anuncios
      .filter((a) => corpo.includes(a.link))
      .map((a) => normalizarAnuncio(a, portal, contexto))
      .filter((a): a is AnuncioLido => a !== null);
  } catch (e) {
    console.error("[mercado] leitura com IA falhou:", e instanceof Error ? e.message : e);
    return [];
  }
}

// ---------------------------------------------------------------------------
// 2. Avaliar imóveis para um comprador
// ---------------------------------------------------------------------------
const ESQUEMA_AVALIACAO = {
  type: "object",
  properties: {
    avaliacoes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          nota: { type: "integer" },
          porque: { type: "string" },
          confirmar: { type: "string" },
        },
        required: ["id", "nota", "porque", "confirmar"],
        additionalProperties: false,
      },
    },
  },
  required: ["avaliacoes"],
  additionalProperties: false,
} as const;

export type Avaliacao = { id: string; nota: number; porque: string; confirmar: string };

// O nome do comprador não se envia: não faz falta para avaliar.
export async function avaliarImoveis(notas: string, imoveis: ImovelMercado[], fora: Map<string, string> = new Map(), descartados = ""): Promise<Avaliacao[] | null> {
  if (!process.env.ANTHROPIC_API_KEY || !imoveis.length) return null;
  const lista = imoveis
    .map((i) => `- id ${i.id}: ${i.titulo ?? ""}; ${i.preco ?? "?"} EUR; ${i.tipologia ?? ""}; ${i.area_m2 ? i.area_m2 + " m2; " : ""}${i.concelho ?? ""}; ${i.resumo ?? ""}${fora.has(i.id) ? `; FORA DO PEDIDO: ${fora.get(i.id)}` : ""}`)
    .join("\n");
  try {
    const r = await new Anthropic().messages.create({
      model: MODELO,
      max_tokens: 8000,
      output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA_AVALIACAO } },
      messages: [
        {
          role: "user",
          content: `És assistente de um consultor imobiliário em Portugal. Estes imóveis já cumprem a zona, o tipo, a tipologia e o orçamento do comprador, exceto os que dizem "FORA DO PEDIDO" (há poucos certos e mostram-se os mais próximos: a nota deles reflete essa falha e nunca passa de 7). Avalia se lhe servem mesmo, usando só o que está no texto de cada anúncio e as notas do consultor.
Notas do consultor: ${notas || "(sem notas: avalia pelos critérios gerais)"}
${descartados ? `O consultor já pôs de parte estes anúncios para este comprador, com o motivo. Usa-os para perceber o que ele não quer e baixa a nota aos parecidos:
${descartados}
` : ""}Imóveis:
${lista}
Para cada imóvel: nota de 0 a 10; "porque" numa frase curta em português de Portugal, com o que o anúncio diz e não se vê nos números (estado, extras, exposição, localização), sem repetir o preço, a tipologia, a área nem a zona, que já estão à vista; "confirmar" com o que o anúncio não esclarece e importa a este comprador, em poucas palavras e sem começar por "Confirmar" (por exemplo "se tem elevador"; vazio se nada). Não inventes factos. Cada frase é lida sozinha, ao lado do seu anúncio: nunca escrevas ids nem compares com outros anúncios.`,
        },
      ],
    });
    const t = texto(r);
    if (!t) return null;
    return (JSON.parse(t) as { avaliacoes: Avaliacao[] }).avaliacoes;
  } catch (e) {
    console.error("[mercado] avaliação falhou:", e instanceof Error ? e.message : e);
    return null;
  }
}
