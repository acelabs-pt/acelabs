// Saúde da recolha dos Imóveis do mercado, para a Torre (só leitura): por portal, anúncios ativos, quantos são de particulares,
// anúncios novos por dia nos últimos 14 dias e quando chegou o último. Só contagens e datas da base partilhada (imoveis_mercado),
// nada das empresas nem dos compradores. Se alguma coisa falhar devolve null: o uso do Cockpit chega à Torre na mesma.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const DIAS = 14;
const PAGINA = 1000;

export type MercadoPortal = { portal: string; ativos: number; particulares: number; ultimo_em: string | null; novos: Record<string, number> };
export type MercadoUso = { dias: number; portais: MercadoPortal[] };

const diaLisboa = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });

export async function lerMercado(sb: SupabaseClient): Promise<MercadoUso | null> {
  try {
    const desde = diaLisboa(new Date(Date.now() - (DIAS - 1) * 864e5));
    const porPortal = new Map<string, MercadoPortal>();
    const de = (portal: string) => {
      if (!porPortal.has(portal)) porPortal.set(portal, { portal, ativos: 0, particulares: 0, ultimo_em: null, novos: {} });
      return porPortal.get(portal)!;
    };
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await sb
        .from("imoveis_mercado")
        .select("portal, anunciante, primeiro_visto")
        .eq("ativo", true)
        .order("id")
        .range(i, i + PAGINA - 1);
      if (error) return null;
      for (const l of (data ?? []) as { portal: string; anunciante: string | null; primeiro_visto: string }[]) {
        const p = de(l.portal);
        p.ativos++;
        if (l.anunciante === "particular") p.particulares++;
        if (l.primeiro_visto >= desde) p.novos[l.primeiro_visto] = (p.novos[l.primeiro_visto] ?? 0) + 1;
      }
      if (!data || data.length < PAGINA) break;
    }
    // Sem migration_particulares.sql ainda não há esta tabela: fica sem a hora do último anúncio.
    const { data: ultimos } = await sb.from("mercado_portais").select("portal, ultimo_em");
    for (const u of (ultimos ?? []) as { portal: string; ultimo_em: string }[]) de(u.portal).ultimo_em = u.ultimo_em;
    return { dias: DIAS, portais: [...porPortal.values()].sort((a, b) => b.ativos - a.ativos) };
  } catch {
    return null;
  }
}
