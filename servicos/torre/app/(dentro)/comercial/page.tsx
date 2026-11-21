import Link from "next/link";
import { exigirSocio } from "@/lib/sessao";
import { carregar } from "@/lib/dados";
import { hojeLisboa } from "@/lib/texto";
import { ROTULO_PRODUTO_PLANO, aberto, atrasado, lerPressupostos, somaFixos, somaInvestimento, type Investimento, type Lead } from "@/lib/comercial";
import { Segmentos, Titulo, Vazio, botaoPrimario } from "@/components/ui";
import type { Tester } from "@/lib/tipos";
import Funil from "./_vistas/Funil";
import Canais from "./_vistas/Canais";
import Simulador from "./_vistas/Simulador";
import Calculadora, { type Predefinicao } from "./_vistas/Calculadora";
import Plano from "./_vistas/Plano";

type Ver = "funil" | "canais" | "calculadora" | "simulador" | "plano";

export default async function Comercial({ searchParams }: { searchParams: { ver?: string; novo?: string; editar?: string; periodo?: string; cenario?: string } }) {
  const { s, socio } = await exigirSocio();
  const ver: Ver = (["funil", "canais", "calculadora", "simulador", "plano"] as const).find((v) => v === searchParams.ver) ?? "funil";
  const hoje = hojeLisboa();

  const [t, rLeads, rInv, rPlano, rTesters] = await Promise.all([
    carregar(s),
    s.from("leads").select("*").order("criado_em", { ascending: false }),
    s.from("investimentos").select("*").order("mes", { ascending: false }),
    s.from("plano_comercial").select("*").eq("id", 1).maybeSingle(),
    s.from("testers").select("id"),
  ]);

  if (rLeads.error || rInv.error || rPlano.error)
    return (
      <>
        <Titulo titulo="Comercial" />
        <Vazio texto="As tabelas do Comercial ainda não existem. Corre npm run schema (ou o ficheiro supabase/migration_comercial.sql no Supabase da Torre) e depois npm run plano para carregar o plano." />
      </>
    );

  const leads = (rLeads.data ?? []) as Lead[];
  const investimentos = (rInv.data ?? []) as Investimento[];
  const p = lerPressupostos(rPlano.data?.pressupostos, hoje.slice(0, 7));
  const texto = (rPlano.data?.texto as string | undefined) ?? "";
  const testersFora = ((rTesters.data ?? []) as Pick<Tester, "id">[]).filter((x) => !leads.some((l) => l.tester_id === x.id)).length;
  const abertos = leads.filter(aberto);

  // Calculadora: produtos do plano como ponto de partida, e o custo por lead e a taxa de fecho reais quando já há dados.
  const predefinicoes: Predefinicao[] = (["cockpit", "cpcv", "painel"] as const).map((k) => ({
    id: k,
    nome: ROTULO_PRODUTO_PLANO[k].nome,
    unidades: ROTULO_PRODUTO_PLANO[k].unidades,
    ...p.precos[k],
    preco: p.precos[k].mensal,
    saida: k === "cockpit" ? p.churnCockpit : Math.round(1000 / 24) / 10,
  }));
  const investido = investimentos.reduce((s, i) => s + i.valor, 0);
  const ganhos = leads.filter((l) => l.estado === "ganho").length;
  const fechados = ganhos + leads.filter((l) => l.estado === "perdido").length;
  const real = {
    cpl: investido && leads.length ? Math.round(investido / leads.length) : null,
    conversao: fechados >= 5 ? Math.round((ganhos / fechados) * 100) : null,
    leads: leads.length,
    fechados,
  };

  return (
    <>
      <Titulo titulo="Comercial" texto="Funil de vendas, o que cada canal custa e traz, uma calculadora de preços e clientes, o simulador do plano e o plano comercial.">
        <Link href="/comercial?ver=funil&novo=1#novo" className={botaoPrimario}>Novo lead</Link>
      </Titulo>

      <Segmentos
        atual={ver}
        opcoes={[
          { valor: "funil", texto: "Funil", href: "/comercial", n: leads.filter((l) => atrasado(l, hoje)).length },
          { valor: "canais", texto: "Canais", href: "/comercial?ver=canais" },
          { valor: "calculadora", texto: "E se...", href: "/comercial?ver=calculadora" },
          { valor: "simulador", texto: "Simulador", href: "/comercial?ver=simulador" },
          { valor: "plano", texto: "Plano", href: "/comercial?ver=plano" },
        ]}
      />

      {ver === "funil" && <Funil leads={leads} abertos={abertos} p={p} socios={t.socios} socioId={socio.id} hoje={hoje} novo={!!searchParams.novo} testersFora={testersFora} />}
      {ver === "canais" && <Canais leads={leads} investimentos={investimentos} p={p} t={t} hoje={hoje} periodo={searchParams.periodo} />}
      {ver === "calculadora" && <Calculadora predefinicoes={predefinicoes} fixos={somaFixos(p)} marketing={somaInvestimento(p)} real={real} />}
      {ver === "simulador" && <Simulador p={p} t={t} hoje={hoje} cenario={searchParams.cenario} />}
      {ver === "plano" && <Plano texto={texto} p={p} editar={!!searchParams.editar} atualizado={(rPlano.data?.atualizado_em as string | undefined) ?? null} />}
    </>
  );
}
