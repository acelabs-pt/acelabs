// Uso do Cockpit para a Torre (só leitura): por empresa (cada agente é uma empresa), quem lá está, quando entrou, se tem notificações e
// Google Calendar ligados, totais e atividade por dia nos últimos 90 dias. Não devolve nomes nem dados dos clientes dos agentes:
// só contagens e datas.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const DIAS = 90;
const PAGINA = 1000;

// O que conta como atividade do agente: o que ele próprio cria ou faz na app. Fica de fora o que as rotinas criam sozinhas
// (tarefas automáticas, sugestões de imóveis) para não parecer ativo quem não abre a app.
const ATIVIDADE: { tipo: string; tabela: string; data: string; filtro?: [string, string] }[] = [
  { tipo: "contactos", tabela: "contactos", data: "created_at" },
  { tipo: "compradores", tabela: "compradores", data: "created_at" },
  { tipo: "proprietarios", tabela: "proprietarios", data: "created_at" },
  { tipo: "angariacoes", tabela: "angariacoes", data: "created_at" },
  { tipo: "acoes_angariacao", tabela: "angariacao_acoes", data: "feita_em" }, // os passos do plano nascem em lote; conta quando o agente os faz
  { tipo: "documentos", tabela: "comprador_documentos", data: "created_at" },
  { tipo: "documentos", tabela: "proprietario_documentos", data: "created_at" },
  { tipo: "chamadas", tabela: "chamadas", data: "ocorreu_em" },
  { tipo: "visitas", tabela: "visitas_externas", data: "created_at" },
  { tipo: "propostas", tabela: "propostas_externas", data: "created_at" },
  { tipo: "tarefas_criadas", tabela: "tarefas", data: "created_at", filtro: ["origem", "manual"] },
  { tipo: "tarefas_feitas", tabela: "tarefas", data: "feita_em" },
  { tipo: "reportes", tabela: "feedback", data: "criado_em" },
];

type Linha = Record<string, unknown> & { empresa_id: string };

async function todas(sb: SupabaseClient, tabela: string, colunas: string, ajustar?: (q: any) => any): Promise<Linha[]> {
  const saida: Linha[] = [];
  for (let de = 0; ; de += PAGINA) {
    let q = sb.from(tabela).select(colunas).range(de, de + PAGINA - 1);
    if (ajustar) q = ajustar(q);
    const { data, error } = await q;
    if (error) throw new Error(`Não foi possível ler ${tabela}.`);
    saida.push(...((data ?? []) as Linha[]));
    if (!data || data.length < PAGINA) return saida;
  }
}

const diaLisboa = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });

export async function lerUso(sb: SupabaseClient, reservadas: string[]) {
  const desde = new Date(Date.now() - DIAS * 864e5).toISOString();
  const agora = new Date().toISOString();

  const [empresas, admin, membros, push, google] = await Promise.all([
    todas(sb, "empresas", "id, codigo, nome, suspensa, criada_em") as Promise<any[]>,
    todas(sb, "empresas_admin", "empresa_id, estado, responsavel") as Promise<any[]>,
    todas(sb, "membros", "user_id, empresa_id") as Promise<any[]>,
    todas(sb, "push_subscricoes", "user_id, tipo") as Promise<any[]>,
    todas(sb, "google_ligacoes", "user_id, estado") as Promise<any[]>,
  ]);

  const contas = new Map<string, { email: string; nome: string | null; criado_em: string; ultimo_login: string | null }>();
  for (let pagina = 1; pagina <= 50; pagina++) {
    const { data, error } = await sb.auth.admin.listUsers({ page: pagina, perPage: 1000 });
    if (error) throw new Error("Não foi possível ler as contas.");
    for (const u of data.users)
      contas.set(u.id, {
        email: u.email ?? "",
        nome: (u.user_metadata?.nome as string | undefined) ?? null,
        criado_em: u.created_at,
        ultimo_login: u.last_sign_in_at ?? null,
      });
    if (data.users.length < 1000) break;
  }

  // Atividade: uma linha por registo com a data, agrupada por empresa, dia e tipo.
  const atividade = new Map<string, { dias: Record<string, number>; tipos: Record<string, number>; ultima: string | null }>();
  const lidas = await Promise.all(
    ATIVIDADE.map((a) =>
      todas(sb, a.tabela, `empresa_id, ${a.data}`, (q) => {
        q = q.gte(a.data, desde).lte(a.data, agora);
        return a.filtro ? q.eq(a.filtro[0], a.filtro[1]) : q;
      }).then((linhas) => ({ a, linhas }))
    )
  );
  for (const { a, linhas } of lidas)
    for (const l of linhas) {
      const quando = l[a.data] as string | null;
      if (!quando) continue;
      const r = atividade.get(l.empresa_id) ?? { dias: {}, tipos: {}, ultima: null };
      const dia = diaLisboa(quando);
      r.dias[dia] = (r.dias[dia] ?? 0) + 1;
      r.tipos[a.tipo] = (r.tipos[a.tipo] ?? 0) + 1;
      if (!r.ultima || quando > r.ultima) r.ultima = quando;
      atividade.set(l.empresa_id, r);
    }

  // Totais (tudo, não só os 90 dias).
  const [compradores, proprietarios, angariacoes, tarefasAbertas, sugestoes] = await Promise.all([
    todas(sb, "compradores", "empresa_id"),
    todas(sb, "proprietarios", "empresa_id"),
    todas(sb, "angariacoes", "empresa_id"),
    todas(sb, "tarefas", "empresa_id, inicio", (q) => q.eq("feita", false)),
    todas(sb, "sugestoes_mercado", "empresa_id, estado"),
  ]);
  const contar = (linhas: Linha[], f: (l: Linha) => boolean = () => true) => {
    const m = new Map<string, number>();
    for (const l of linhas) if (f(l)) m.set(l.empresa_id, (m.get(l.empresa_id) ?? 0) + 1);
    return m;
  };
  const totais = {
    compradores: contar(compradores),
    proprietarios: contar(proprietarios),
    angariacoes: contar(angariacoes),
    tarefas_abertas: contar(tarefasAbertas),
    tarefas_atrasadas: contar(tarefasAbertas, (l) => typeof l.inicio === "string" && l.inicio < agora),
    sugestoes_novas: contar(sugestoes, (l) => l.estado === "nova"),
    sugestoes_enviadas: contar(sugestoes, (l) => l.estado === "enviada"),
  };

  const adminDe = new Map(admin.map((a) => [a.empresa_id, a]));
  return {
    gerado_em: agora,
    dias: DIAS,
    empresas: empresas
      .filter((e) => !reservadas.includes(e.codigo))
      .map((e) => {
        const a = atividade.get(e.id);
        return {
          codigo: e.codigo as string,
          nome: e.nome as string,
          suspensa: Boolean(e.suspensa),
          criada_em: e.criada_em as string,
          estado: (adminDe.get(e.id)?.estado as string | undefined) ?? null,
          responsavel: (adminDe.get(e.id)?.responsavel as string | undefined) ?? null,
          membros: membros
            .filter((m) => m.empresa_id === e.id && contas.has(m.user_id))
            .map((m) => ({
              ...contas.get(m.user_id)!,
              notificacoes: push.filter((p) => p.user_id === m.user_id).map((p) => p.tipo as string),
              google: (google.find((g) => g.user_id === m.user_id)?.estado as string | undefined) ?? null,
            })),
          totais: Object.fromEntries(Object.entries(totais).map(([k, m]) => [k, m.get(e.id) ?? 0])),
          dias: a?.dias ?? {},
          tipos: a?.tipos ?? {},
          ultima_atividade: a?.ultima ?? null,
        };
      }),
  };
}
