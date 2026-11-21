import Link from "next/link";
import { euros } from "@/lib/dinheiro";
import { mesCurto, nomeMes } from "@/lib/texto";
import { mrr } from "@/lib/tesouraria";
import {
  CANAIS,
  CENARIOS,
  FASES,
  PRODUTOS_PLANO,
  ROTULO_CANAL,
  ROTULO_PRODUTO_PLANO,
  economiaPorCliente,
  mrrPrevisto,
  projetar,
  resumirCenario,
  somaFixos,
  somaInvestimento,
  somarMeses,
  type Pressupostos,
} from "@/lib/comercial";
import type { Tudo } from "@/lib/dados";
import { guardarPressupostos } from "@/app/acoes-comercial";
import { Formulario } from "@/components/Formulario";
import { Cartao, Numero, Segmentos, campo, rotulo } from "@/components/ui";

const ed = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
const um = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));

export default function Simulador({ p, t, hoje, cenario }: { p: Pressupostos; t: Tudo; hoje: string; cenario?: string }) {
  const escolhido = CENARIOS.find((c) => c.nome.toLowerCase() === cenario) ?? CENARIOS[1];
  const meses = projetar(p, escolhido.fator);
  const resumos = CENARIOS.map((c) => ({ ...c, r: resumirCenario(p, c.fator) }));
  const fixos = somaFixos(p);
  const canais = somaInvestimento(p);
  const vazio = !fixos && PRODUTOS_PLANO.every((k) => !p.precos[k].mensal && !p.precos[k].arranque);

  // Real: mensalidade dos contratos ativos e custos médios dos últimos 3 meses completos (sem a constituição).
  const mesAtual = hoje.slice(0, 7);
  const mrrReal = mrr(t.contratos, hoje);
  const previsto = mrrPrevisto(p, hoje);
  const ultimos3 = [1, 2, 3].map((i) => somarMeses(mesAtual, -i));
  const cats = new Map(t.categorias.map((c) => [c.id, c]));
  const custoReal = t.movimentos
    .filter((m) => m.valor < 0 && ultimos3.includes(m.data.slice(0, 7)) && m.categoria_id && cats.get(m.categoria_id)?.tipo === "custo" && cats.get(m.categoria_id)?.grupo !== "Constituição")
    .reduce((s, m) => s - m.valor, 0);

  return (
    <>
      {vazio && (
        <p className="rounded-2xl bg-ambar-fundo px-4 py-3 text-sm text-ambar-texto">
          O simulador ainda não tem preços nem custos. Carrega o plano com <code>npm run plano</code> (a partir de business-center/plano-comercial/plano.json) ou preenche os pressupostos em baixo.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Custos fixos por mês" valor={fixos} nota={`Mais ${euros(canais)} nos canais de venda`} />
        <Numero legenda="Custo real por mês" valor={Math.round(custoReal / 3)} nota="Média dos últimos 3 meses, sem a constituição" />
        <Numero legenda="Mensalidades hoje (MRR)" valor={mrrReal} nota={previsto !== null ? `O plano previa ${euros(previsto)}` : mesAtual < p.inicio ? `O plano começa em ${nomeMes(p.inicio)}` : "O plano já terminou: atualizar o início"} href="/contactos" />
        <Numero legenda="Equilíbrio (realista)" valor={resumos[1].r.mesEquilibrio ? nomeMes(resumos[1].r.mesEquilibrio) : "Não chega em 12 meses"} nota="Mensalidades pagam os custos do mês" />
      </div>

      <Cartao titulo={`Três cenários, de ${nomeMes(p.inicio)} a ${nomeMes(somarMeses(p.inicio, 11))}`}>
        <div className="grid gap-3 md:grid-cols-3">
          {resumos.map(({ nome, fator, r }) => (
            <Link
              key={nome}
              href={`/comercial?ver=simulador&cenario=${nome.toLowerCase()}#mes-a-mes`}
              className={`block rounded-2xl border p-4 ${nome === escolhido.nome ? "border-azul bg-azul-suave" : "border-linha hover:bg-black/[0.02]"}`}
            >
              <p className="text-sm font-semibold text-tinta">
                {nome} <span className="font-normal text-secundario">({Math.round(fator * 100)}% das metas)</span>
              </p>
              <dl className="numero mt-2 space-y-1 text-sm">
                <div className="flex justify-between gap-2"><dt className="text-secundario">Mensalidades no mês 12</dt><dd className="font-semibold text-tinta">{euros(r.mrrFinal)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-secundario">Receita do ano</dt><dd className="text-tinta">{euros(r.receitaAno)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-secundario">Custos do ano</dt><dd className="text-tinta">{euros(r.custosAno)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-secundario">Resultado do ano</dt><dd className={`font-semibold ${r.resultadoAno < 0 ? "text-ambar-texto" : "text-verde"}`}>{euros(r.resultadoAno)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-secundario">Caixa a ter de reserva</dt><dd className="text-tinta">{euros(-r.necessidade)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-secundario">Equilíbrio mensal</dt><dd className="text-tinta">{r.mesEquilibrio ? mesCurto(r.mesEquilibrio) : "-"}</dd></div>
              </dl>
            </Link>
          ))}
        </div>
        <p className="mt-3 text-sm text-secundario">Sem IVA nem IRC e sem salários dos sócios. A «caixa a ter de reserva» é o ponto mais baixo do resultado acumulado: o que tem de existir na conta (capital ou suprimentos) para aguentar até as mensalidades pagarem os custos.</p>
      </Cartao>

      <Cartao titulo="Quanto vale cada cliente">
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="numero w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-linha text-secundario">
                <th scope="col" className="py-2 pr-3 font-semibold">Produto</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Arranque</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Mensalidade</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Margem por mês</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Vida (meses)</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Valor do cliente</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Máximo para o ganhar</th>
                <th scope="col" className="py-2 text-right font-semibold">Para pagar os fixos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {PRODUTOS_PLANO.map((k) => {
                const e = economiaPorCliente(p, k);
                const pr = p.precos[k];
                const u = ROTULO_PRODUTO_PLANO[k];
                return (
                  <tr key={k}>
                    <th scope="row" className="py-2 pr-3 font-medium text-tinta">{u.nome} <span className="font-normal text-secundario">por {u.unidade}</span></th>
                    <td className="py-2 pr-3 text-right">{euros(pr.arranque)}</td>
                    <td className="py-2 pr-3 text-right">{euros(pr.mensal)}</td>
                    <td className="py-2 pr-3 text-right">{k === "diagnostico" ? "-" : euros(e.margem)}</td>
                    <td className="py-2 pr-3 text-right">{k === "diagnostico" ? "-" : um(e.meses)}</td>
                    <td className="py-2 pr-3 text-right font-semibold text-tinta">{euros(e.ltv)}</td>
                    <td className="py-2 pr-3 text-right">{euros(e.cacMaximo)}</td>
                    <td className="py-2 text-right">{e.paraPagarFixos === null ? "-" : `${e.paraPagarFixos} ${e.paraPagarFixos === 1 ? u.unidade : u.unidades}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-secundario">
          Valor do cliente: arranque mais a margem mensal durante a vida média (Cockpit: 1 a dividir pela saída mensal; contratos: 24 meses). Máximo para o ganhar: um terço desse valor. É o teto do custo por cliente de cada canal.
        </p>
      </Cartao>

      <Cartao titulo={`Mês a mês, cenário ${escolhido.nome.toLowerCase()}`}>
        <div id="mes-a-mes" className="-mx-1 scroll-mt-24 overflow-x-auto px-1">
          <table className="numero w-full min-w-[820px] text-left text-sm lg:min-w-0 [&_td]:whitespace-nowrap">
            <thead>
              <tr className="border-b border-linha text-secundario">
                <th scope="col" className="py-2 pr-3 font-semibold">Mês</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Consultores</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Agências CPCV</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Painéis</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Diagnósticos</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Mensalidades</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Receita</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Custos</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Resultado</th>
                <th scope="col" className="py-2 text-right font-semibold">Acumulado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {meses.map((m, i) => (
                <tr key={m.mes} className={i === 3 || i === 6 ? "border-t-2 border-t-azul/30" : ""}>
                  <th scope="row" className="py-2 pr-3 font-medium text-tinta">{mesCurto(m.mes)}</th>
                  <td className="py-2 pr-3 text-right">{Math.round(m.ativos.cockpit)}{m.novos.cockpit ? <span className="text-verde"> +{m.novos.cockpit}</span> : null}</td>
                  <td className="py-2 pr-3 text-right">{m.ativos.cpcv}{m.novos.cpcv ? <span className="text-verde"> +{m.novos.cpcv}</span> : null}</td>
                  <td className="py-2 pr-3 text-right">{m.ativos.painel}{m.novos.painel ? <span className="text-verde"> +{m.novos.painel}</span> : null}</td>
                  <td className="py-2 pr-3 text-right">{m.novos.diagnostico || "-"}</td>
                  <td className="py-2 pr-3 text-right font-semibold text-tinta">{euros(m.mrr)}</td>
                  <td className="py-2 pr-3 text-right">{euros(m.receita)}</td>
                  <td className="py-2 pr-3 text-right">{euros(m.custos)}</td>
                  <td className={`py-2 pr-3 text-right ${m.resultado < 0 ? "text-ambar-texto" : "text-verde"}`}>{euros(m.resultado)}</td>
                  <td className={`py-2 text-right ${m.acumulado < 0 ? "text-ambar-texto" : "text-tinta"}`}>{euros(m.acumulado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-secundario">Fases: {FASES.map((f) => `${f.nome.toLowerCase()} (${f.meses} meses)`).join(", ")}. O número verde é quantos entram nesse mês.</p>
      </Cartao>

      <Cartao titulo="Custos fixos por mês" acao={<span className="numero text-sm font-semibold text-tinta">{euros(fixos)}</span>}>
        {p.custosFixos.length ? (
          <ul className="divide-y divide-linha text-sm">
            {p.custosFixos.map((c) => (
              <li key={c.nome} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block text-tinta">{c.nome}</span>
                  {c.nota && <span className="block text-xs text-secundario">{c.nota}</span>}
                </span>
                <span className="numero shrink-0 font-semibold text-tinta">{euros(c.valor)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secundario">Sem custos fixos registados.</p>
        )}
      </Cartao>

      <details className="rounded-3xl border border-linha bg-white p-5" id="pressupostos">
        <summary className="cursor-pointer text-lg font-semibold text-tinta">Mudar os pressupostos</summary>
        <div className="mt-4">
          <Formulario acao={guardarPressupostos} botao="Guardar simulador" limpar={false} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
              <div>
                <label htmlFor="s-inicio" className={rotulo}>Primeiro mês do plano</label>
                <input id="s-inicio" name="inicio" type="month" required defaultValue={p.inicio} className={campo} />
              </div>
              <div>
                <label htmlFor="s-churn" className={rotulo}>Saída mensal do Cockpit (%)</label>
                <input id="s-churn" name="churn" inputMode="decimal" defaultValue={String(p.churnCockpit).replace(".", ",")} className={`${campo} numero`} />
              </div>
            </div>

            <fieldset>
              <legend className="mb-2 text-base font-semibold text-tinta">Preços (EUR, sem IVA) e metas de clientes novos por fase</legend>
              <div className="space-y-4">
                {PRODUTOS_PLANO.map((k) => {
                  const u = ROTULO_PRODUTO_PLANO[k];
                  return (
                    <div key={k} className="rounded-2xl border border-linha p-4">
                      <p className="mb-3 text-sm font-semibold text-tinta">{u.nome} <span className="font-normal text-secundario">(por {u.unidade})</span></p>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 [&>*]:min-w-0">
                        {(
                          [
                            ["arranque", k === "diagnostico" ? "Preço" : "Arranque"],
                            ["mensal", "Mensalidade"],
                            ["variavel", "Custo variável/mês"],
                          ] as const
                        ).map(([c, r]) =>
                          k === "diagnostico" && c === "mensal" ? null : (
                            <div key={c}>
                              <label htmlFor={`s-${k}-${c}`} className="mb-1 block text-xs font-medium text-secundario">{r}</label>
                              <input id={`s-${k}-${c}`} name={`${k}_${c}`} inputMode="decimal" placeholder="0,00" defaultValue={ed(p.precos[k][c])} className={`${campo} numero`} />
                            </div>
                          ),
                        )}
                        {FASES.map((f, i) => (
                          <div key={f.nome}>
                            <label htmlFor={`s-${k}-meta-${i}`} className="mb-1 block text-xs font-medium text-secundario">{f.nome} ({f.meses} m)</label>
                            <input id={`s-${k}-meta-${i}`} name={`${k}_meta_${i}`} type="number" min={0} defaultValue={p.metas[k][i]} className={`${campo} numero`} />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-base font-semibold text-tinta">Custos fixos por mês (EUR)</legend>
              <div className="space-y-2">
                {[...p.custosFixos, { nome: "", valor: 0, nota: "" }, { nome: "", valor: 0, nota: "" }].map((c, i) => (
                  <div key={i} className="grid grid-cols-[1fr_7rem] gap-2 sm:grid-cols-[1fr_8rem_1fr]">
                    <input name={`custo_nome_${i}`} aria-label="Custo" placeholder="Novo custo" defaultValue={c.nome} className={campo} />
                    <input name={`custo_valor_${i}`} aria-label="Valor por mês" inputMode="decimal" placeholder="0,00" defaultValue={ed(c.valor)} className={`${campo} numero`} />
                    <input name={`custo_nota_${i}`} aria-label="Nota" placeholder="Nota (de onde vem o valor)" defaultValue={c.nota ?? ""} className={`${campo} col-span-2 sm:col-span-1`} />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-sm text-secundario">Para tirar um custo, apaga o nome.</p>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-base font-semibold text-tinta">Investimento por canal, por mês (EUR)</legend>
              <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
                {CANAIS.map((c) => (
                  <div key={c}>
                    <label htmlFor={`s-inv-${c}`} className="mb-1 block text-xs font-medium text-secundario">{ROTULO_CANAL[c]}</label>
                    <input id={`s-inv-${c}`} name={`inv_${c}`} inputMode="decimal" placeholder="0,00" defaultValue={ed(p.investimento.find((x) => x.canal === c)?.valor ?? 0)} className={`${campo} numero`} />
                  </div>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-base font-semibold text-tinta">Metas de atividade por semana (os dois sócios)</legend>
              <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
                <div>
                  <label htmlFor="s-contactos" className={rotulo}>Contactos</label>
                  <input id="s-contactos" name="contactos" type="number" min={0} defaultValue={p.atividade.contactos} className={`${campo} numero`} />
                </div>
                <div>
                  <label htmlFor="s-conversas" className={rotulo}>Conversas</label>
                  <input id="s-conversas" name="conversas" type="number" min={0} defaultValue={p.atividade.conversas} className={`${campo} numero`} />
                </div>
              </div>
            </fieldset>
          </Formulario>
        </div>
      </details>
    </>
  );
}
