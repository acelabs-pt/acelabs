// Imóveis do mercado: ler os emails de alerta dos portais (idealista e outros) e preparar os anúncios para a base partilhada.
// Funções puras (sem rede), usadas pela rota /api/mercado/recolher e testadas em testes/unidade-mercado.ts.
// As regras de "serve a este comprador" vivem no SQL (mercado_serve, migration_imoveis_mercado.sql); aqui fica a mesma
// regra em TypeScript só para os testes e para a pré-visualização local.
import { concelhosDe, freguesiasDe, DISTRITOS } from "@/lib/localizacoes";
import { corresponde, type PerfilComprador, type Zona } from "@/lib/oportunidades";

export type ImovelMercado = {
  id: string;
  portal: string;
  id_portal: string;
  link: string;
  foto: string | null;
  titulo: string | null;
  resumo: string | null;
  preco: number | null;
  tipo_imovel: string | null;
  tipologia: string | null;
  area_m2: number | null;
  distrito: string | null;
  concelho: string | null;
  freguesia: string | null;
  preco_anterior: number | null;
  primeiro_visto: string;
  ativo?: boolean;
};

export type SugestaoMercado = {
  id: string;
  comprador_id: string;
  nota: number | null;
  porque: string | null;
  confirmar: string | null;
  estado: "nova" | "enviada" | "descartada";
  motivo: "novo" | "baixou";
  imoveis_mercado: ImovelMercado;
};

export type AnuncioLido = Omit<ImovelMercado, "id" | "preco_anterior" | "primeiro_visto" | "ativo"> & { anunciante: "particular" | null };

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------
const ENTIDADES: Record<string, string> = {
  nbsp: " ", euro: "€", sup2: "²", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", ordm: "º", ordf: "ª", deg: "º",
  mdash: "-", ndash: "-", hellip: "...", laquo: '"', raquo: '"', ldquo: '"', rdquo: '"', lsquo: "'", rsquo: "'", middot: "·", bull: "·",
  szlig: "ss", times: "x",
};
const ACENTOS: Record<string, string> = { acute: "́", grave: "̀", circ: "̂", tilde: "̃", uml: "̈", cedil: "̧" };

/** Descodifica entidades HTML, também as codificadas duas vezes ("&amp;atilde;"), como vêm em alguns emails. */
export function entidades(s: string): string {
  for (let volta = 0; volta < 2; volta++) {
    s = s
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&([a-z]+);/gi, (m, e: string) => {
        if (ENTIDADES[e] ?? ENTIDADES[e.toLowerCase()]) return ENTIDADES[e] ?? ENTIDADES[e.toLowerCase()];
        const a = e.match(/^([a-z])(acute|grave|circ|tilde|uml|cedil)$/i);
        return a ? (a[1] + ACENTOS[a[2].toLowerCase()]).normalize("NFC") : m;
      });
  }
  return s.replace(/[\u2013\u2014]/g, "-"); // travessões dos portais passam a hífen
}

/** HTML -> texto corrido. */
export function limpar(html: string): string {
  return entidades(
    html
      .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/(p|div|td|tr|li|h\d)>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** HTML -> texto com os links e as imagens à vista ("[link: ...]"), para a leitura por IA de formatos desconhecidos. */
export function textoComLinks(html: string): string {
  const s = html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi, (_, src: string) => (/^https:/.test(src) && !/(logo|icon|badge|pixel|track|spacer)/i.test(src) ? ` [foto: ${src}] ` : " "))
    .replace(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/gi, (_, href: string) => ` [link: ${entidades(href)}] `)
    .replace(/<br\s*\/?>|<\/(p|div|td|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  return entidades(s).replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{2,}/g, "\n").trim();
}

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const contem = (texto: string, nome: string) => new RegExp(`(^|[^a-z0-9])${escapar(nome)}([^a-z0-9]|$)`).test(texto);

// ---------------------------------------------------------------------------
// Zona (distrito, concelho, freguesia) a partir do texto do anúncio
// ---------------------------------------------------------------------------
type Local = { distrito: string; concelho: string; freguesia: string | null };

// Concelhos, do nome mais comprido para o mais curto ("Vila Nova de Famalicão" antes de "Famalicão").
const CONCELHOS = DISTRITOS.flatMap((d) => concelhosDe(d).map((c) => ({ distrito: d, concelho: c, chave: sem(c) }))).sort(
  (a, b) => b.chave.length - a.chave.length,
);

/** Nomes por que uma freguesia aparece nos anúncios: "União das freguesias de Braga (São José de São Lázaro e São João
 *  do Souto)" aparece como "São José de São Lázaro" ou "São João do Souto"; "Braga (São Vítor)" como "São Vítor". */
function partesDaFreguesia(nome: string, concelho: string): string[] {
  const uniao = nome.match(/^uni[aã]o das freguesias de (.+)$/i);
  const corpo = uniao ? uniao[1] : nome;
  const parenteses = corpo.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  const dentro = parenteses ? parenteses[2] : corpo;
  const partes = uniao ? dentro.split(/,\s*|\s+e\s+/) : [dentro];
  return [...new Set(partes.map((p) => p.trim()))].filter((p) => sem(p).length > 3 && sem(p) !== sem(concelho));
}

type Parte = Local & { freguesia: string; chave: string };
const PARTES: Parte[] = CONCELHOS.flatMap(({ distrito, concelho }) =>
  freguesiasDe(distrito, concelho).flatMap((f) => partesDaFreguesia(f, concelho).map((p) => ({ distrito, concelho, freguesia: f, chave: sem(p) }))),
).sort((a, b) => b.chave.length - a.chave.length);
const CONCELHOS_DE_PARTE = new Map<string, Set<string>>();
for (const p of PARTES) CONCELHOS_DE_PARTE.set(p.chave, (CONCELHOS_DE_PARTE.get(p.chave) ?? new Set()).add(`${p.distrito}|${p.concelho}`));

function concelhoEm(texto: string) {
  const t = sem(texto);
  return CONCELHOS.find((x) => contem(t, x.chave)) ?? null;
}

/**
 * Distrito, concelho e (se aparecer) freguesia. Procura primeiro no título (onde os portais escrevem "rua, freguesia,
 * concelho"), depois no resto do texto, e por fim no contexto (por exemplo o nome da pesquisa guardada no assunto do email).
 * Uma freguesia sozinha só decide o concelho se o nome for único no país.
 */
export function zonaDoTexto(texto: string, titulo = "", contexto = ""): { distrito: string | null; concelho: string | null; freguesia: string | null } {
  const segmentos = titulo.split(/,\s*/).slice(1).reverse(); // depois da primeira vírgula, do fim para o princípio
  let c = segmentos.map(concelhoEm).find(Boolean) ?? concelhoEm(titulo) ?? concelhoEm(texto);
  const noTitulo = sem(titulo);

  if (!c) {
    // sem concelho escrito: uma freguesia de nome único no país (procurada só no título, para não apanhar ruas)
    const t = sem(segmentos.join(" , ") || titulo);
    const p = PARTES.find((x) => CONCELHOS_DE_PARTE.get(x.chave)!.size === 1 && contem(t, x.chave));
    if (p) return { distrito: p.distrito, concelho: p.concelho, freguesia: p.freguesia };
    c = concelhoEm(contexto);
    if (!c) return { distrito: null, concelho: null, freguesia: null };
    return { distrito: c.distrito, concelho: c.concelho, freguesia: null };
  }
  // freguesia: primeiro no título; no resto do texto só nomes compridos (os curtos, como "Lago", são palavras comuns)
  const doConcelho = PARTES.filter((x) => x.concelho === c!.concelho && x.distrito === c!.distrito);
  const f = doConcelho.find((x) => contem(noTitulo, x.chave)) ?? doConcelho.find((x) => x.chave.length > 6 && contem(sem(texto), x.chave));
  return { distrito: c.distrito, concelho: c.concelho, freguesia: f?.freguesia ?? null };
}

// ---------------------------------------------------------------------------
// Portais
// ---------------------------------------------------------------------------
type Portal = { nome: string; remetentes: RegExp; link: RegExp; canonico?: (id: string, url: string) => string };

/** Como reconhecer o link de um anúncio em cada portal (o grupo 1 é o id do anúncio no portal). */
export const PORTAIS: Portal[] = [
  {
    nome: "idealista",
    remetentes: /idealista\./i,
    link: /^https?:\/\/(?:www\.)?idealista\.(?:pt|com)\/(?:[a-z]{2}\/)?imovel\/(\d{5,})/i,
    canonico: (id) => `https://www.idealista.pt/imovel/${id}/`,
  },
  {
    nome: "imovirtual",
    remetentes: /imovirtual\./i,
    link: /^https?:\/\/(?:www\.)?imovirtual\.com\/(?:pt\/)?anuncio\/[^?#]*?-(ID[0-9A-Za-z]+)/i,
  },
  {
    nome: "supercasa",
    remetentes: /supercasa\./i,
    link: /^https?:\/\/(?:www\.)?supercasa\.pt\/(?:comprar|venda)[^?#]*?\/i(\d{4,})/i,
  },
  {
    nome: "casasapo",
    remetentes: /casa\.sapo\.|sapo\.pt/i,
    // .../comprar-apartamento-t3-braga-...-533a9c63-9bf0-11f1-9a8d-060000000057.html
    link: /^https?:\/\/casa\.sapo\.pt\/[^?#]*?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.html/i,
  },
  {
    nome: "olx",
    remetentes: /olx\.pt/i,
    // .../d/anuncio/t3-famalico-venda-IDJKkjQ.html
    link: /^https?:\/\/(?:www\.|m\.)?olx\.pt\/d\/(?:anuncio\/)?[^?#]*?-(ID[0-9A-Za-z]+)\.html/i,
  },
  {
    nome: "custojusto",
    remetentes: /custojusto\.pt/i,
    // .../braga/imobiliario/apartamentos/apartamento-t2-1-duplex-45419699
    link: /^https?:\/\/(?:www\.)?custojusto\.pt\/[^?#]*?\/imobiliario\/[^?#]*?-(\d{6,})(?=[/?#]|$)/i,
  },
  {
    nome: "casafari",
    remetentes: /casafari\./i,
    link: /^https?:\/\/(?:[a-z]+\.)?casafari\.com\/[^?#]*?(?:property|propriedade|listing|imovel)[^?#]*?\/(\d{4,}|[0-9a-f-]{8,})/i,
  },
];

/**
 * O email vem de uma pesquisa guardada só com particulares? Combinado com o Pedro (2026-12-09): essas pesquisas têm um nome
 * começado por "Particulares" (ex. "Particulares Braga"), e os portais põem o nome da pesquisa no assunto do alerta.
 */
export function dePesquisaDeParticulares(assunto: string): boolean {
  return /\bparticulares\b/i.test(assunto);
}

export function portalDoRemetente(de: string): string | null {
  return PORTAIS.find((p) => p.remetentes.test(de))?.nome ?? null;
}

/** Links de tracking escondem o endereço verdadeiro num parâmetro: tenta-o descodificado também. */
function candidatosDeLink(href: string): string[] {
  const h = entidades(href);
  const lista = [h];
  try {
    const d = decodeURIComponent(h);
    // cada "http" dentro do endereço descodificado é um candidato (o do anúncio vem a seguir ao do tracking)
    if (d !== h) lista.push(d, ...d.split(/(?=https?:\/\/)/).map((p) => p.split(/[\s"'&]/)[0]).filter((p) => /^https?:\/\//.test(p)));
  } catch {
    /* href mal formado */
  }
  return lista;
}

function reconhecer(href: string, portal: string): { id: string; link: string } | null {
  const p = PORTAIS.find((x) => x.nome === portal);
  if (!p) return null;
  for (const url of candidatosDeLink(href)) {
    const m = url.match(p.link);
    if (!m) continue;
    const limpo = url.split(/[?#]/)[0];
    const id = m[1] ?? limpo.replace(/^https?:\/\/[^/]+/, "").replace(/\/$/, "");
    if (!id) continue;
    return { id, link: p.canonico ? p.canonico(id, limpo) : limpo };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Campos do anúncio
// ---------------------------------------------------------------------------
const TIPOS: [RegExp, string][] = [
  [/\b(apartamento|andar|duplex|penthouse|estudio|loft|flat)\b/, "Apartamento"],
  [/\b(moradia|vivenda|casa|quinta|herdade|chale)\b/, "Moradia"],
  [/\b(terreno|lote)\b/, "Terreno"],
  [/\b(armazem|pavilhao)\b/, "Armazém"],
  [/\b(loja|escritorio|consultorio)\b/, "Loja"],
  [/\b(predio|edificio)\b/, "Prédio"],
];
function tipoDe(titulo: string, texto: string): string | null {
  for (const t of [sem(titulo), sem(texto)]) for (const [re, tipo] of TIPOS) if (re.test(t)) return tipo;
  return null;
}

function tipologiaDe(texto: string): string | null {
  const m = texto.match(/\b[TV]\s?(\d{1,2})(?:\+\d)?\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 5 ? "T5 ou mais" : `T${n}`;
}

// Milhares com ponto ou espaço ("219.000", "219 000"), mas nunca a colar a tipologia ("T2 100 m²" não é 2100).
const NUMERO = String.raw`(?<![A-Za-z\d])(\d{1,3}(?:[.\s ]\d{3})+|\d{3,9})`;
function precoDe(texto: string): { valor: number; trecho: string } | null {
  // "219.000 €" ou "€ 219.000", mas nunca "2.825 €/m²"
  const re = new RegExp(String.raw`${NUMERO}(?:,\d{2})?\s?€(?!\s?\/\s?m)|€\s?${NUMERO}(?:,\d{2})?(?!\s?\/\s?m)`, "g");
  for (let m; (m = re.exec(texto)); ) {
    const valor = Number((m[1] ?? m[2]).replace(/[.\s ]/g, ""));
    if (valor >= 1000) return { valor, trecho: m[0] };
  }
  return null;
}

function areaDe(texto: string): number | null {
  const m = texto.match(/(?<![A-Za-z\d.,])(\d{1,3}(?:[.\s]\d{3})+|\d{1,6})(?:,\d+)?\s?m(?:²|2)(?![a-z])/i);
  if (!m) return null;
  const n = Number(m[1].replace(/[.\s]/g, ""));
  return n > 0 && n < 1000000 ? n : null;
}

/**
 * Um anúncio por cada link de imóvel do portal; as características vêm do texto entre esse link e o anúncio seguinte.
 * `contexto` é texto à volta (assunto do email, nome da pesquisa) e só serve para acertar a zona quando o anúncio não a diz.
 */
/**
 * Os portais misturam arrendamentos nos resultados de venda. Fora: título que diz arrendar ou alugar à cabeça, preço
 * "por mês", ou uma casa abaixo de 10 000 €. "Arrendado" ou "ideal para arrendamento" é venda a investidor e fica.
 */
export function eArrendamento(titulo: string, preco: number | null | undefined, casa: boolean): boolean {
  if (/(arrenda|aluga)-se|^\W*(arrenda|arrendo|aluga|alugo|arrendamento)\b|(€|eur)\s*(\/|por)\s*m[eê]s/i.test(titulo)) return true;
  return casa && !!preco && preco < 10000;
}
const eCasa = (tipo: string | null, tipologia: string | null) => tipo === "Apartamento" || tipo === "Moradia" || (!tipo && !!tipologia);

// Onde acabam os anúncios num alerta, e textos de botões que não são o título.
const RODAPE = /Ver todos os an(?:ú|&uacute;)ncios|Este an(?:ú|&uacute;)ncio ajusta-se/i;
const BOTAO = /^(ver( \d+)? fotos?|ver an[úu]ncio|contactar|ver mais)$/i;

export function lerAlerta(html: string, portal = "idealista", contexto = ""): AnuncioLido[] {
  const re = /<a\b[^>]*\bhref="([^"]+)"[^>]*>/gi;
  const inicios: { id: string; link: string; pos: number }[] = [];
  const vistos = new Set<string>();
  for (let m; (m = re.exec(html)); ) {
    const r = reconhecer(m[1], portal);
    if (!r || vistos.has(r.id)) continue;
    vistos.add(r.id);
    inicios.push({ ...r, pos: m.index });
  }
  const lidos: AnuncioLido[] = inicios.map((x, n) => {
    // Os emails verdadeiros trazem milhares de caracteres de HTML por anúncio: o último vai até ao rodapé, não a um tamanho curto.
    const ate = html.slice(x.pos, n + 1 < inicios.length ? inicios[n + 1].pos : x.pos + 40000);
    const bloco = ate.split(RODAPE)[0].replace(/<[^>]*$/, ""); // sem a etiqueta cortada a meio
    const texto = limpar(bloco);
    // título: o texto do primeiro link deste anúncio que tenha texto (o da foto não tem)
    let titulo = "";
    const ancoras = /<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    for (let a; !titulo && (a = ancoras.exec(bloco)); ) if (reconhecer(a[1], portal)?.id === x.id && !BOTAO.test(limpar(a[2]))) titulo = limpar(a[2]);
    const foto = [...bloco.matchAll(/<img\b[^>]*\bsrc="(https:[^"]+)"/gi)].map((m) => entidades(m[1])).find((s) => !/(logo|icon|badge|pixel|track|spacer)/i.test(s)) ?? null;
    const preco = precoDe(texto);
    const resumo = texto
      .replace(titulo, "")
      .replace(preco?.trecho ?? "\u0000", "")
      .replace(/\d{1,3}(?:[.\s]\d{3})*(?:,\d+)?\s?€\s?\/\s?m(?:²|2)/gi, "")
      .replace(/\bVer \d+ fotos?\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    return {
      portal,
      id_portal: x.id,
      link: x.link,
      foto,
      titulo: titulo.slice(0, 150) || null,
      resumo: resumo.slice(0, 500) || null,
      preco: preco?.valor ?? null,
      tipo_imovel: tipoDe(titulo, texto),
      tipologia: tipologiaDe(`${titulo} ${texto}`),
      area_m2: areaDe(texto),
      anunciante: /\bparticular\b/i.test(texto) ? "particular" : null,
      ...zonaDoTexto(texto, titulo, contexto),
    };
  });
  return lidos.filter((a) => !eArrendamento(a.titulo ?? "", a.preco, eCasa(a.tipo_imovel, a.tipologia)));
}

/** Completa um anúncio que a IA leu de um formato desconhecido: zona pelos nomes oficiais, tipo e tipologia normalizados. */
export function normalizarAnuncio(
  a: { link: string; titulo?: string | null; preco?: number | null; tipologia?: string | null; area_m2?: number | null; localizacao?: string | null; foto?: string | null; particular?: boolean | null; descricao?: string | null },
  portal: string,
  contexto = "",
): AnuncioLido | null {
  if (!/^https:\/\//.test(a.link)) return null;
  const reconhecido = reconhecer(a.link, portal);
  const limpo = a.link.split(/[?#]/)[0];
  const titulo = (a.titulo ?? "").slice(0, 150);
  const texto = `${a.localizacao ?? ""} ${a.descricao ?? ""}`;
  const tipologia = tipologiaDe(`${a.tipologia ?? ""} ${titulo}`);
  if (eArrendamento(titulo, a.preco, eCasa(tipoDe(titulo, texto), tipologia))) return null;
  if (!a.preco && !tipologia) return null; // sem preço nem tipologia não há nada para comparar com um comprador
  return {
    portal,
    id_portal: reconhecido?.id ?? limpo.replace(/^https?:\/\/[^/]+/, "").replace(/\/$/, "").slice(-60),
    link: reconhecido?.link ?? limpo,
    foto: a.foto && /^https:\/\//.test(a.foto) ? a.foto : null,
    titulo: titulo || null,
    resumo: (a.descricao ?? "").slice(0, 500) || null,
    preco: a.preco && a.preco >= 1000 ? Math.round(a.preco) : null,
    tipo_imovel: tipoDe(titulo, texto),
    tipologia,
    area_m2: a.area_m2 && a.area_m2 > 0 ? a.area_m2 : null,
    anunciante: a.particular ? "particular" : null,
    ...zonaDoTexto(`${titulo} ${texto}`, a.localizacao ? `x, ${a.localizacao}` : titulo, contexto),
  };
}

// ---------------------------------------------------------------------------
// Comprador
// ---------------------------------------------------------------------------
/** A mesma regra do SQL (mercado_serve) e do Cockpit (corresponde): zona, tipo, tipologia e preço até +10%. */
export function serveAoComprador(perfil: PerfilComprador, zonas: Zona[], i: Pick<ImovelMercado, "tipo_imovel" | "tipologia" | "distrito" | "concelho" | "freguesia" | "preco">): boolean {
  return corresponde(perfil, zonas, { ...i, valor: i.preco });
}

const precoTexto = (p: number | null | undefined) => (p ? `${Math.round(p).toLocaleString("pt-PT")} €` : null);

/** Mensagem para o comprador com um imóvel: título, preço e link. O agente pode editá-la no WhatsApp antes de enviar. */
export function mensagemImovel(nome: string, i: Pick<ImovelMercado, "titulo" | "link"> & { preco?: number | null }): string {
  const primeiro = nome.split(" ")[0];
  const linha = [i.titulo ?? "Imóvel", precoTexto(i.preco)].filter(Boolean).join(", ");
  return `Olá ${primeiro}, encontrei este imóvel que pode ser do seu interesse:\n${linha}\n${i.link}\n\nQuer que marque uma visita?`;
}

/** Vários imóveis numa só mensagem, numerados, para o comprador responder com os números. */
export function mensagemVarios(nome: string, imoveis: (Pick<ImovelMercado, "titulo" | "link"> & { preco?: number | null })[]): string {
  if (imoveis.length === 1) return mensagemImovel(nome, imoveis[0]);
  const primeiro = nome.split(" ")[0];
  const lista = imoveis.map((i, n) => `${n + 1}. ${[i.titulo ?? "Imóvel", precoTexto(i.preco)].filter(Boolean).join(", ")}\n${i.link}`).join("\n\n");
  return `Olá ${primeiro}, separei ${imoveis.length} imóveis que podem ser do seu interesse:\n\n${lista}\n\nDiga-me os números dos que quer visitar.`;
}

/** Porque um anúncio não serve (escolhido ao remover); a IA usa-os nas avaliações seguintes do mesmo comprador. */
export const MOTIVOS_DESCARTE = ["Caro", "Zona", "Estado", "Tipologia", "Pequeno", "Já viu"];

/** Abaixo desta nota da IA o anúncio fica escondido atrás de "Ver mais". */
export const NOTA_MINIMA = 5;

/** Os que se mostram logo: enviados, ainda sem nota, ou com nota de NOTA_MINIMA para cima. */
export const visivel = (s: { nota: number | null; estado: string }) => s.estado === "enviada" || s.nota == null || s.nota >= NOTA_MINIMA;

/**
 * O mesmo imóvel aparece muitas vezes (em vários portais, ou publicado duas vezes): com o mesmo preço, área, tipologia
 * e concelho mostra-se um só cartão. Fica o primeiro da lista (o de melhor nota) e os outros ficam ligados a ele.
 */
export function juntarRepetidos<T extends { imoveis_mercado: ImovelMercado }>(lista: T[]): (T & { repetidos: T[] })[] {
  const grupos = new Map<string, T & { repetidos: T[] }>();
  const saida: (T & { repetidos: T[] })[] = [];
  for (const s of lista) {
    const i = s.imoveis_mercado;
    const chave = i.preco && i.area_m2 ? [i.preco, Math.round(i.area_m2), i.tipologia, i.concelho].join("|") : null;
    const igual = chave ? grupos.get(chave) : undefined;
    if (igual) {
      igual.repetidos.push(s);
      continue;
    }
    const novo = { ...s, repetidos: [] as T[] };
    saida.push(novo);
    if (chave) grupos.set(chave, novo);
  }
  return saida;
}

/**
 * Os anúncios a mostrar em "Procurar imóveis": juntam-se os repetidos de cada comprador e vai-se um a um por comprador
 * (o melhor de cada, depois o segundo de cada...), para os 10 não serem todos do mesmo.
 */
export function escolherDez<T extends { comprador_id: string; nota: number | null; imoveis_mercado: ImovelMercado }>(lista: T[], quantos = 10): (T & { repetidos: T[] })[] {
  const melhores = [...lista].sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || b.imoveis_mercado.primeiro_visto.localeCompare(a.imoveis_mercado.primeiro_visto));
  const porComprador = new Map<string, T[]>();
  for (const s of melhores) porComprador.set(s.comprador_id, [...(porComprador.get(s.comprador_id) ?? []), s]);
  const filas = [...porComprador.values()].map((v) => juntarRepetidos(v));
  const saida: (T & { repetidos: T[] })[] = [];
  for (let volta = 0; saida.length < quantos && filas.some((v) => v.length > volta); volta++)
    for (const v of filas) if (v[volta] && saida.length < quantos) saida.push(v[volta]);
  return saida;
}
