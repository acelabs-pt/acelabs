import Anthropic from "@anthropic-ai/sdk";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { baseDoSaldo, diasQueDura, janelas, precisaCarregar, type LinhaCusto, type RegistoCredito } from "./consumos";

// Lê os custos da organização na Anthropic (só servidor, só leituras). Precisa de ANTHROPIC_ADMIN_KEY: uma chave de
// administrador, que é diferente da ANTHROPIC_API_KEY. As respostas ficam em cache 15 minutos: os dados da Anthropic
// atrasam horas e o Início não deve esperar por eles a cada visita.

export const temChaveAdmin = () => Boolean(process.env.ANTHROPIC_ADMIN_KEY);

const cliente = () => new Anthropic({ apiKey: process.env.ANTHROPIC_ADMIN_KEY, timeout: 8000, maxRetries: 1 });

const ultimosDias = unstable_cache(
  async (hoje: string) => {
    const c = cliente();
    const dia = (n: number) => new Date(Date.parse(`${hoje}T00:00:00Z`) + n * 864e5).toISOString();
    const ler = async (fim: number) => {
      const linhas: LinhaCusto[] = [];
      for await (const i of c.beta.organization.analytics.cost.list({
        starting_at: dia(fim - 31),
        ending_at: dia(fim),
        time_bucket_width: "1d",
        group_by: ["model", "api_key_id"],
        limit: 1000,
      }))
        linhas.push({ dia: i.starting_at.slice(0, 10), modelo: i.group.model, chave: i.group.api_key_id, centimos: Number(i.cost.amount) });
      return linhas;
    };
    // Até amanhã às 00:00 UTC, para incluir hoje; se a API recusar um fim no futuro, até hoje.
    const linhas = await ler(1).catch((e) => {
      if (e instanceof Anthropic.BadRequestError) return ler(0);
      throw e;
    });
    const nomes: Record<string, string> = {};
    for await (const k of c.beta.organization.apiKeys.list()) nomes[k.id] = k.name;
    return { linhas, nomes, lidoEm: new Date().toISOString() };
  },
  ["consumos-ultimos-dias"],
  { revalidate: 900 },
);

const gastoDesde = unstable_cache(
  async (desde: string) => {
    const c = cliente();
    let total = 0;
    for (const j of janelas(desde, new Date())) for await (const i of c.beta.organization.analytics.cost.list({ ...j, limit: 1000 })) total += Number(i.cost.amount);
    return total;
  },
  ["consumos-gasto-desde"],
  { revalidate: 900 },
);

function explicar(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "A Anthropic recusou a chave de administrador. Confirma a ANTHROPIC_ADMIN_KEY.";
  if (e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) return "Esta chave não tem acesso aos relatórios de custo. Tem de ser uma chave de administrador de uma organização.";
  if (e instanceof Anthropic.RateLimitError) return "Demasiados pedidos à Anthropic. Volta daqui a um minuto.";
  return "Não foi possível ler os custos na Anthropic agora.";
}

export async function lerRegistos(s: SupabaseClient): Promise<RegistoCredito[] | null> {
  const { data, error } = await s.from("api_creditos").select("*").order("quando", { ascending: false });
  return error ? null : (data as RegistoCredito[]); // null: falta correr o SQL
}

export async function lerConsumos(registos: RegistoCredito[], hoje: string) {
  const base = baseDoSaldo(registos);
  let custos: Awaited<ReturnType<typeof ultimosDias>> | null = null;
  let gasto: number | null = null;
  let erro: string | null = null;
  if (temChaveAdmin()) {
    try {
      [custos, gasto] = await Promise.all([ultimosDias(hoje), base.leitura ? gastoDesde(base.leitura.quando) : Promise.resolve(null)]);
    } catch (e) {
      erro = explicar(e);
    }
  }
  const total = custos?.linhas.reduce((a, l) => a + l.centimos, 0) ?? 0;
  // Sem o gasto da API o saldo mostrado é só o registado (e a página di-lo).
  const saldo = base.leitura ? base.leitura.valor + base.carregado - (gasto ?? 0) : null;
  const dias = saldo === null ? null : diasQueDura(saldo, total, 31);
  return { ...base, custos, gasto, erro, total, saldo, dias, baixo: saldo !== null && precisaCarregar(saldo, base.minimo, dias) };
}
