import { euros } from "@/lib/dinheiro";
import { mesCurto, mesTitulo } from "@/lib/texto";
import { CANAIS, ROTULO_CANAL, porCanal, somaInvestimento, somarMeses, taxa, type Investimento, type Lead, type Pressupostos } from "@/lib/comercial";
import type { Tudo } from "@/lib/dados";
import { apagarInvestimento, registarInvestimento } from "@/app/acoes-comercial";
import { Formulario } from "@/components/Formulario";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import { Cartao, Segmentos, Vazio, campo, rotulo } from "@/components/ui";

const ouTraco = (c: number | null) => (c === null ? "-" : euros(c));

export default function Canais({ leads, investimentos, p, t, hoje, periodo }: { leads: Lead[]; investimentos: Investimento[]; p: Pressupostos; t: Tudo; hoje: string; periodo?: string }) {
  const mes = hoje.slice(0, 7);
  const per = periodo === "ano" || periodo === "tudo" ? periodo : "3m";
  const de = per === "3m" ? somarMeses(mes, -2) : per === "ano" ? `${hoje.slice(0, 4)}-01` : undefined;
  const linhas = porCanal(leads, investimentos, de, mes);
  const tot = linhas.reduce(
    (s, x) => ({ investido: s.investido + x.investido, leads: s.leads + x.leads, conversas: s.conversas + x.conversas, propostas: s.propostas + x.propostas, ganhos: s.ganhos + x.ganhos, mrr: s.mrr + x.mrrGanho }),
    { investido: 0, leads: 0, conversas: 0, propostas: 0, ganhos: 0, mrr: 0 },
  );

  // Gasto real em "Marketing e vendas" nos movimentos (o que saiu do banco), para comparar com o que se atribuiu a canais.
  const catsMarketing = new Set(t.categorias.filter((c) => c.grupo === "Marketing e vendas").map((c) => c.id));
  const meses = Array.from({ length: 6 }, (_, i) => somarMeses(mes, i - 5));
  const realPorMes = new Map<string, number>();
  for (const m of t.movimentos) if (m.categoria_id && catsMarketing.has(m.categoria_id) && m.valor < 0) realPorMes.set(m.data.slice(0, 7), (realPorMes.get(m.data.slice(0, 7)) ?? 0) - m.valor);
  const atribuidoPorMes = new Map<string, number>();
  for (const i of investimentos) atribuidoPorMes.set(i.mes.slice(0, 7), (atribuidoPorMes.get(i.mes.slice(0, 7)) ?? 0) + i.valor);

  const planoMes = somaInvestimento(p);
  const esteMes = investimentos.filter((i) => i.mes.startsWith(mes));
  const ultimos = investimentos.slice(0, 30);

  return (
    <>
      <Segmentos
        atual={per}
        opcoes={[
          { valor: "3m", texto: "Últimos 3 meses", href: "/comercial?ver=canais" },
          { valor: "ano", texto: `Em ${hoje.slice(0, 4)}`, href: "/comercial?ver=canais&periodo=ano" },
          { valor: "tudo", texto: "Tudo", href: "/comercial?ver=canais&periodo=tudo" },
        ]}
      />

      <Cartao titulo="O que cada canal custa e traz">
        {linhas.length ? (
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-linha text-secundario">
                  <th scope="col" className="py-2 pr-3 font-semibold">Canal</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Investido</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Leads</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Conversas</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Propostas</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Ganhos</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold" title="Custo por lead">Custo por lead</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold" title="Custo por cliente ganho">Custo por cliente</th>
                  <th scope="col" className="py-2 text-right font-semibold">Mensalidade ganha</th>
                </tr>
              </thead>
              <tbody className="numero divide-y divide-linha">
                {linhas.map((x) => (
                  <tr key={x.canal}>
                    <th scope="row" className="py-2 pr-3 font-medium text-tinta">{ROTULO_CANAL[x.canal]}</th>
                    <td className="py-2 pr-3 text-right">{x.investido ? euros(x.investido) : "-"}</td>
                    <td className="py-2 pr-3 text-right">{x.leads}</td>
                    <td className="py-2 pr-3 text-right">{x.conversas}{x.leads ? <span className="text-secundario"> ({taxa(x.conversas, x.leads)}%)</span> : null}</td>
                    <td className="py-2 pr-3 text-right">{x.propostas}</td>
                    <td className="py-2 pr-3 text-right font-semibold text-tinta">{x.ganhos}</td>
                    <td className="py-2 pr-3 text-right">{ouTraco(x.cpl)}</td>
                    <td className="py-2 pr-3 text-right">{ouTraco(x.cac)}</td>
                    <td className="py-2 text-right">{x.mrrGanho ? euros(x.mrrGanho) : "-"}</td>
                  </tr>
                ))}
                <tr className="font-semibold text-tinta">
                  <th scope="row" className="py-2 pr-3">Total</th>
                  <td className="py-2 pr-3 text-right">{euros(tot.investido)}</td>
                  <td className="py-2 pr-3 text-right">{tot.leads}</td>
                  <td className="py-2 pr-3 text-right">{tot.conversas}</td>
                  <td className="py-2 pr-3 text-right">{tot.propostas}</td>
                  <td className="py-2 pr-3 text-right">{tot.ganhos}</td>
                  <td className="py-2 pr-3 text-right">{tot.investido && tot.leads ? euros(Math.round(tot.investido / tot.leads)) : "-"}</td>
                  <td className="py-2 pr-3 text-right">{tot.investido && tot.ganhos ? euros(Math.round(tot.investido / tot.ganhos)) : "-"}</td>
                  <td className="py-2 text-right">{euros(tot.mrr)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <Vazio texto="Ainda não há leads nem investimento neste período." />
        )}
        <p className="mt-3 text-sm text-secundario">
          Os leads contam no mês em que entraram; o investimento, no mês em que foi feito. Custo por cliente acima do máximo do Simulador durante dois meses seguidos: cortar ou mudar esse canal.
        </p>
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo={`Investimento em ${mesTitulo(mes).toLowerCase()}`}>
          <ul className="divide-y divide-linha text-sm">
            {CANAIS.filter((c) => p.investimento.some((x) => x.canal === c) || esteMes.some((x) => x.canal === c)).map((c) => {
              const previsto = p.investimento.find((x) => x.canal === c)?.valor ?? 0;
              const feito = esteMes.filter((x) => x.canal === c).reduce((s, x) => s + x.valor, 0);
              return (
                <li key={c} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-tinta">{ROTULO_CANAL[c]}</span>
                  <span className="numero text-right">
                    <span className={feito > previsto && previsto ? "font-semibold text-ambar-texto" : "font-semibold text-tinta"}>{euros(feito)}</span>
                    <span className="text-secundario"> de {euros(previsto)}</span>
                  </span>
                </li>
              );
            })}
            <li className="flex items-center justify-between gap-3 py-2 font-semibold">
              <span>Total</span>
              <span className="numero">
                {euros(esteMes.reduce((s, x) => s + x.valor, 0))}
                <span className="font-normal text-secundario"> de {euros(planoMes)} planeados</span>
              </span>
            </li>
          </ul>
        </Cartao>

        <Cartao titulo="Gasto real em marketing e vendas">
          <ul className="divide-y divide-linha text-sm">
            {meses.map((m) => {
              const real = realPorMes.get(m) ?? 0;
              const atribuido = atribuidoPorMes.get(m) ?? 0;
              return (
                <li key={m} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-tinta">{mesCurto(m)}</span>
                  <span className="numero text-right">
                    <span className="font-semibold text-tinta">{euros(real)}</span>
                    <span className="text-secundario"> no banco, {euros(atribuido)} atribuídos a canais</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-sm text-secundario">Do banco: movimentos com as categorias Publicidade e Prospeção.</p>
        </Cartao>
      </div>

      <Cartao titulo="Registar investimento">
        <Formulario acao={registarInvestimento} botao="Registar">
          <div className="grid gap-4 sm:grid-cols-4 [&>*]:min-w-0">
            <div>
              <label htmlFor="inv-mes" className={rotulo}>Mês</label>
              <input id="inv-mes" name="mes" type="month" required defaultValue={mes} className={campo} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="inv-canal" className={rotulo}>Canal</label>
              <select id="inv-canal" name="canal" required defaultValue="" className={campo}>
                <option value="" disabled>Escolher</option>
                {CANAIS.map((c) => (
                  <option key={c} value={c}>{ROTULO_CANAL[c]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="inv-valor" className={rotulo}>Valor (EUR)</label>
              <input id="inv-valor" name="valor" inputMode="decimal" required placeholder="0,00" className={`${campo} numero`} />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="inv-notas" className={rotulo}>Notas</label>
              <input id="inv-notas" name="notas" placeholder="Campanha, anúncio, evento..." className={campo} />
            </div>
          </div>
        </Formulario>
        {ultimos.length > 0 && (
          <ul className="mt-5 divide-y divide-linha border-t border-linha text-sm">
            {ultimos.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2">
                <span className="numero w-16 shrink-0 text-secundario">{mesCurto(i.mes.slice(0, 7))}</span>
                <span className="min-w-0 flex-1 truncate text-tinta">
                  {ROTULO_CANAL[i.canal]}
                  {i.notas ? <span className="text-secundario"> · {i.notas}</span> : null}
                </span>
                <span className="numero font-semibold text-tinta">{euros(i.valor)}</span>
                <form action={apagarInvestimento}>
                  <input type="hidden" name="id" value={i.id} />
                  <BotaoConfirmar texto="Apagar" pergunta="Apagar este investimento?" className="min-h-[36px] rounded-full px-3 text-xs font-semibold text-ambar-texto hover:bg-ambar-fundo" />
                </form>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </>
  );
}
