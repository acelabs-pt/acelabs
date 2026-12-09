// Consumos da API da Anthropic: contas puras (sem rede), testadas em testes/unidade.ts. Tudo em cêntimos de dólar.
// A Anthropic não tem API que diga quantos créditos restam. O saldo é uma estimativa: o último saldo que um sócio copiou
// da consola, mais os carregamentos registados depois, menos o gasto que a API reporta desde essa leitura.

export type RegistoCredito = { id: string; tipo: "saldo" | "carregamento" | "minimo"; valor: number; quando: string; nota: string | null };
export type LinhaCusto = { dia: string; modelo: string | null; chave: string | null; centimos: number };

export const MINIMO_POR_OMISSAO = 1000; // 10 USD
export const DIAS_DE_AVISO = 14;

const maisRecente = (rs: RegistoCredito[], tipo: RegistoCredito["tipo"]) =>
  rs.filter((r) => r.tipo === tipo).sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando))[0] ?? null;

export function baseDoSaldo(rs: RegistoCredito[]) {
  const leitura = maisRecente(rs, "saldo");
  const carregado = leitura ? rs.filter((r) => r.tipo === "carregamento" && Date.parse(r.quando) > Date.parse(leitura.quando)).reduce((a, r) => a + r.valor, 0) : 0;
  return { leitura, carregado, minimo: maisRecente(rs, "minimo")?.valor ?? MINIMO_POR_OMISSAO };
}

/** Quantos dias dura o saldo ao ritmo médio dado (null sem gasto: não há ritmo). */
export function diasQueDura(saldo: number, gasto: number, dias: number): number | null {
  if (gasto <= 0 || dias <= 0) return null;
  return Math.max(0, Math.floor(saldo / (gasto / dias)));
}

export function precisaCarregar(saldo: number, minimo: number, dias: number | null): boolean {
  return saldo <= minimo || (dias !== null && dias <= DIAS_DE_AVISO);
}

export function somarPor(linhas: LinhaCusto[], campo: "dia" | "modelo" | "chave"): [string, number][] {
  const m = new Map<string, number>();
  for (const l of linhas) m.set(l[campo] ?? "", (m.get(l[campo] ?? "") ?? 0) + l.centimos);
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** Janelas de 31 dias (o máximo por pedido) desde um instante; a última fica sem fim (a API usa "agora"). */
export function janelas(desde: string, agora: Date): { starting_at: string; ending_at?: string }[] {
  const passo = 31 * 864e5;
  const r: { starting_at: string; ending_at?: string }[] = [];
  let de = Math.floor(Date.parse(desde) / 36e5) * 36e5; // a API arredonda à hora
  for (; de + passo < agora.getTime(); de += passo) r.push({ starting_at: new Date(de).toISOString(), ending_at: new Date(de + passo).toISOString() });
  r.push({ starting_at: new Date(de).toISOString() });
  return r;
}

export function dolares(centimos: number): string {
  return `${(centimos / 100 + 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}
