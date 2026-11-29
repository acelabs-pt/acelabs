"use client";

import { useState } from "react";
import { euros, paraCentimos } from "@/lib/dinheiro";
import { Cartao, Numero, campo, rotulo } from "@/components/ui";

/** Valor escrito à mão em euros ("1.234,56", "150") para cêntimos; vazio ou inválido conta como 0. */
const cent = (t: string) => Math.max(0, paraCentimos(t) ?? 0);

const CUSTOS_FIXOS = [
  { nome: "Supabase", valor: "20" },
  { nome: "Vercel", valor: "20" },
  { nome: "Gmail", valor: "16" },
  { nome: "Contabilidade", valor: "120" },
  { nome: "Meta ads", valor: "150" },
];
const OUTROS = 3;

export default function Simulador() {
  const [inicio, setInicio] = useState("2");
  const [porMes, setPorMes] = useState("2");
  const [mensal, setMensal] = useState("150");
  const [fee, setFee] = useState("800");
  const [opcao, setOpcao] = useState<1 | 2>(1);
  const [unico, setUnico] = useState("");
  const [feeTokens, setFeeTokens] = useState("");
  const [custos, setCustos] = useState(CUSTOS_FIXOS.map((c) => c.valor));
  const [outros, setOutros] = useState(Array.from({ length: OUTROS }, () => ({ nome: "", valor: "" })));

  // Entram consultores ao longo do ano: `inicio` em janeiro e, em média, mais `porMes` em cada mês seguinte.
  const numero = (t: string) => Math.max(0, Number(t.replace(",", ".")) || 0);
  const ativosNoMes = Array.from({ length: 12 }, (_, m) => numero(inicio) + numero(porMes) * m);
  const consultoresFim = ativosNoMes[11];
  const mesesDeConsultor = ativosNoMes.reduce((x, v) => x + v, 0);
  const qtd = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));
  const mensalCent = cent(mensal);
  const feeCent = cent(fee);

  // Opção 1: subscrição por cada consultor ativo em cada mês; o fee de construção paga-se uma vez por consultor que entra.
  const subscricoesAno = mensalCent * mesesDeConsultor;
  const feesTotal = feeCent * consultoresFim;
  const totalAno = subscricoesAno + feesTotal;
  // Opção 2: valor único por consultor que entra e um fee mensal (tokens) por consultor ativo.
  const unicoCent = cent(unico);
  const tokensCent = cent(feeTokens);
  const unicoTotal = unicoCent * consultoresFim;
  const tokensMes = tokensCent * consultoresFim;
  const tokensAno = tokensCent * mesesDeConsultor;
  const totalAno2 = unicoTotal + tokensAno;
  const custosMes = custos.reduce((x, v) => x + cent(v), 0) + outros.reduce((x, o) => x + cent(o.valor), 0);
  // EBITDA simples: o que se fatura no ano menos os custos do ano (os custos mensais vezes 12).
  const ebitda1 = totalAno - custosMes * 12;
  const ebitda2 = totalAno2 - custosMes * 12;

  return (
    <>
      <Cartao
        titulo="Pressupostos"
        acao={
          <div role="group" aria-label="Opção" className="inline-flex rounded-full border border-linha bg-white p-0.5">
            {([1, 2] as const).map((o) => (
              <button key={o} type="button" aria-pressed={opcao === o} onClick={() => setOpcao(o)} className={`min-h-[36px] rounded-full px-4 text-sm font-semibold ${opcao === o ? "bg-azul text-white" : "text-secundario hover:text-tinta"}`}>
                Opção {o}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
          <div>
            <label htmlFor="s-inicio" className={rotulo}>Consultores em janeiro</label>
            <input id="s-inicio" inputMode="numeric" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campo} />
          </div>
          <div>
            <label htmlFor="s-pormes" className={rotulo}>Novos consultores por mês (média)</label>
            <input id="s-pormes" inputMode="decimal" value={porMes} onChange={(e) => setPorMes(e.target.value)} className={campo} />
          </div>
          {opcao === 1 ? (
            <>
              <div>
                <label htmlFor="s-mensal" className={rotulo}>Subscrição mensal (€, sem IVA)</label>
                <input id="s-mensal" inputMode="decimal" value={mensal} onChange={(e) => setMensal(e.target.value)} className={campo} />
              </div>
              <div>
                <label htmlFor="s-fee" className={rotulo}>Fee de construção do cockpit (€ por consultor, sem IVA)</label>
                <input id="s-fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} className={campo} />
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="s-unico" className={rotulo}>Valor único (€ por consultor, sem IVA)</label>
                <input id="s-unico" inputMode="decimal" value={unico} onChange={(e) => setUnico(e.target.value)} className={campo} />
              </div>
              <div>
                <label htmlFor="s-tokens" className={rotulo}>Fee mensal (tokens) (€ por consultor, sem IVA)</label>
                <input id="s-tokens" inputMode="decimal" value={feeTokens} onChange={(e) => setFeeTokens(e.target.value)} className={campo} />
              </div>
            </>
          )}
        </div>
      </Cartao>

      <details className="group rounded-3xl border border-linha bg-white p-5">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <h2 className="text-lg font-semibold text-tinta">Custos mensais</h2>
          <span className="flex items-center gap-3 text-base text-secundario">
            <span className="numero font-semibold text-tinta">{euros(custosMes)} por mês</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="transition-transform group-open:rotate-180">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
          {CUSTOS_FIXOS.map((c, i) => (
            <div key={c.nome}>
              <label htmlFor={`c-${i}`} className={rotulo}>{c.nome} (€ por mês)</label>
              <input id={`c-${i}`} inputMode="decimal" value={custos[i]} onChange={(e) => setCustos(custos.map((v, j) => (j === i ? e.target.value : v)))} className={campo} />
            </div>
          ))}
        </div>
        <p className="mb-3 mt-5 text-sm font-medium text-tinta">Outros custos</p>
        <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
          {outros.map((o, i) => (
            <div key={i} className="space-y-2">
              <input aria-label={`Nome do outro custo ${i + 1}`} placeholder="Nome do custo" value={o.nome} onChange={(e) => setOutros(outros.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} className={campo} />
              <input aria-label={`Valor mensal do outro custo ${i + 1} (€)`} inputMode="decimal" placeholder="€ por mês" value={o.valor} onChange={(e) => setOutros(outros.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} className={campo} />
            </div>
          ))}
        </div>
      </details>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Custos no ano" valor={custosMes * 12} nota={`${euros(custosMes)} por mês`} />
      </div>

      {opcao === 1 ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero legenda="Subscrições no ano" valor={subscricoesAno} nota={`${qtd(consultoresFim)} consultores em dezembro, ${euros(consultoresFim ? Math.round(subscricoesAno / consultoresFim) : 0)} por consultor`} />
            <Numero legenda="Fees de construção" valor={feesTotal} nota="Cobrados uma só vez" />
            <Numero legenda="Total faturado no ano" valor={totalAno} nota={`Mensalidades em dezembro: ${euros(mensalCent * consultoresFim)} por mês`} />
            <Numero legenda="EBITDA" valor={ebitda1} nota={`${euros(Math.round(ebitda1 / 12))} por mês (média)`} tom={ebitda1 >= 0 ? "verde" : "vermelho"} />
          </div>
          <p className="text-sm text-secundario">Valores sem IVA. Assume os consultores a entrar mês a mês (janeiro com o número inicial, depois a média por mês), a pagar a subscrição desde o mês em que entram, e o fee pago uma vez por cada um. O EBITDA é o total faturado menos os custos do ano (custos mensais vezes 12).</p>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero legenda="Valor único" valor={unicoTotal} nota={`${qtd(consultoresFim)} consultores no ano, cobrado uma só vez`} />
            <Numero legenda="Fee mensal (tokens) em dezembro" valor={tokensMes} nota={`${qtd(consultoresFim)} consultores, por mês`} />
            <Numero legenda="Fees (tokens) no ano" valor={tokensAno} nota="12 meses" />
            <Numero legenda="Total faturado no ano" valor={totalAno2} />
            <Numero legenda="EBITDA" valor={ebitda2} nota={`${euros(Math.round(ebitda2 / 12))} por mês (média)`} tom={ebitda2 >= 0 ? "verde" : "vermelho"} />
          </div>
          <p className="text-sm text-secundario">Valores sem IVA. Assume os consultores a entrar mês a mês (janeiro com o número inicial, depois a média por mês), o valor único pago uma vez por cada um e o fee de tokens pago desde o mês em que entram. O EBITDA é o total faturado menos os custos do ano (custos mensais vezes 12).</p>
        </>
      )}
    </>
  );
}
