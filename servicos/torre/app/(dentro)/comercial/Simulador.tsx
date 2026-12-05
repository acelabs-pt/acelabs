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

export default function Simulador() {
  const [inicio, setInicio] = useState("2");
  const [porMes, setPorMes] = useState("2");
  // Opção 1: dois tipos de cliente. Semestral: 130 por mês, com a obrigação de subscrever 6 meses. Anual: 100 por mês, 12 meses.
  const [inicioS, setInicioS] = useState("2");
  const [porMesS, setPorMesS] = useState("2");
  const [precoSemestral, setPrecoSemestral] = useState("130");
  const [inicioA, setInicioA] = useState("0");
  const [porMesA, setPorMesA] = useState("0");
  const [precoAnual, setPrecoAnual] = useState("100");
  const [fee, setFee] = useState("");
  const [opcao, setOpcao] = useState<1 | 2>(1);
  const [unico, setUnico] = useState("");
  const [feeTokens, setFeeTokens] = useState("");
  const [custos, setCustos] = useState(CUSTOS_FIXOS.map((c) => ({ ...c })));
  const [aAdicionar, setAAdicionar] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoValor, setNovoValor] = useState("");
  const [erroCusto, setErroCusto] = useState("");

  // Entram consultores ao longo do ano: `inicio` em janeiro e, em média, mais `porMes` em cada mês seguinte.
  const numero = (t: string) => Math.max(0, Number(t.replace(",", ".")) || 0);
  const ativosNoMes = Array.from({ length: 12 }, (_, m) => numero(inicio) + numero(porMes) * m);
  const consultoresFim = ativosNoMes[11];
  const mesesDeConsultor = ativosNoMes.reduce((x, v) => x + v, 0);
  const qtd = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));
  // Cada tipo de cliente entra ao seu ritmo: em janeiro o número inicial e, em média, mais `porMes` em cada mês seguinte.
  const rampa = (ini: string, pm: string) => {
    const ativos = Array.from({ length: 12 }, (_, m) => numero(ini) + numero(pm) * m);
    return { fim: ativos[11], meses: ativos.reduce((x, v) => x + v, 0) };
  };
  const sem = rampa(inicioS, porMesS);
  const anu = rampa(inicioA, porMesA);
  const semCent = cent(precoSemestral);
  const anuCent = cent(precoAnual);
  const feeCent = cent(fee);

  // Opção 1: a subscrição de cada tipo é o preço por mês vezes os meses de consultor; o fee de construção paga-se uma vez por consultor que entra.
  const subsSemestral = semCent * sem.meses;
  const subsAnual = anuCent * anu.meses;
  const subscricoesAno = subsSemestral + subsAnual;
  const consultoresFim1 = sem.fim + anu.fim;
  const feesTotal = feeCent * consultoresFim1;
  const totalAno = subscricoesAno + feesTotal;
  // Opção 2: valor único por consultor que entra e um fee mensal (tokens) por consultor ativo.
  const unicoCent = cent(unico);
  const tokensCent = cent(feeTokens);
  const unicoTotal = unicoCent * consultoresFim;
  const tokensMes = tokensCent * consultoresFim;
  const tokensAno = tokensCent * mesesDeConsultor;
  const totalAno2 = unicoTotal + tokensAno;
  const custosMes = custos.reduce((x, c) => x + cent(c.valor), 0);
  const adicionarCusto = () => {
    if (!novoNome.trim()) return setErroCusto("Diz o nome do custo.");
    if (paraCentimos(novoValor) === null) return setErroCusto("Escreve o valor mensal.");
    setCustos([...custos, { nome: novoNome.trim(), valor: novoValor }]);
    setNovoNome("");
    setNovoValor("");
    setErroCusto("");
    setAAdicionar(false);
  };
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
        {opcao === 1 ? (
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-semibold text-tinta">Clientes semestrais <span className="font-normal text-secundario">(obrigatório subscrever 6 meses)</span></p>
              <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
                <div>
                  <label htmlFor="ss-inicio" className={rotulo}>Consultores em janeiro</label>
                  <input id="ss-inicio" inputMode="numeric" value={inicioS} onChange={(e) => setInicioS(e.target.value)} className={campo} />
                </div>
                <div>
                  <label htmlFor="ss-pormes" className={rotulo}>Novos consultores por mês (média)</label>
                  <input id="ss-pormes" inputMode="decimal" value={porMesS} onChange={(e) => setPorMesS(e.target.value)} className={campo} />
                </div>
                <div>
                  <label htmlFor="ss-preco" className={rotulo}>Subscrição mensal (€, sem IVA)</label>
                  <input id="ss-preco" inputMode="decimal" value={precoSemestral} onChange={(e) => setPrecoSemestral(e.target.value)} className={campo} />
                </div>
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-tinta">Clientes anuais <span className="font-normal text-secundario">(subscrição por 12 meses)</span></p>
              <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
                <div>
                  <label htmlFor="sa-inicio" className={rotulo}>Consultores em janeiro</label>
                  <input id="sa-inicio" inputMode="numeric" value={inicioA} onChange={(e) => setInicioA(e.target.value)} className={campo} />
                </div>
                <div>
                  <label htmlFor="sa-pormes" className={rotulo}>Novos consultores por mês (média)</label>
                  <input id="sa-pormes" inputMode="decimal" value={porMesA} onChange={(e) => setPorMesA(e.target.value)} className={campo} />
                </div>
                <div>
                  <label htmlFor="sa-preco" className={rotulo}>Subscrição mensal (€, sem IVA)</label>
                  <input id="sa-preco" inputMode="decimal" value={precoAnual} onChange={(e) => setPrecoAnual(e.target.value)} className={campo} />
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
              <div>
                <label htmlFor="s-fee" className={rotulo}>Fee de construção do cockpit (€ por consultor, sem IVA)</label>
                <input id="s-fee" inputMode="decimal" placeholder="Preenche o valor" value={fee} onChange={(e) => setFee(e.target.value)} className={campo} />
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
            <div>
              <label htmlFor="s-inicio" className={rotulo}>Consultores em janeiro</label>
              <input id="s-inicio" inputMode="numeric" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campo} />
            </div>
            <div>
              <label htmlFor="s-pormes" className={rotulo}>Novos consultores por mês (média)</label>
              <input id="s-pormes" inputMode="decimal" value={porMes} onChange={(e) => setPorMes(e.target.value)} className={campo} />
            </div>
            <div>
              <label htmlFor="s-unico" className={rotulo}>Valor único (€ por consultor, sem IVA)</label>
              <input id="s-unico" inputMode="decimal" value={unico} onChange={(e) => setUnico(e.target.value)} className={campo} />
            </div>
            <div>
              <label htmlFor="s-tokens" className={rotulo}>Fee mensal (tokens) (€ por consultor, sem IVA)</label>
              <input id="s-tokens" inputMode="decimal" value={feeTokens} onChange={(e) => setFeeTokens(e.target.value)} className={campo} />
            </div>
          </div>
        )}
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
          {custos.map((c, i) => (
            <div key={`${c.nome}-${i}`}>
              <label htmlFor={`c-${i}`} className={rotulo}>
                {c.nome} (€ por mês)
                {i >= CUSTOS_FIXOS.length && (
                  <button type="button" onClick={() => setCustos(custos.filter((_, j) => j !== i))} className="ml-2 text-xs font-semibold text-secundario hover:text-tinta">Remover</button>
                )}
              </label>
              <input id={`c-${i}`} inputMode="decimal" value={c.valor} onChange={(e) => setCustos(custos.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} className={campo} />
            </div>
          ))}
        </div>
        {aAdicionar ? (
          <div className="mt-5 rounded-2xl border border-linha p-4">
            <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
              <div>
                <label htmlFor="n-nome" className={rotulo}>Nome do custo</label>
                <input id="n-nome" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} className={campo} autoFocus />
              </div>
              <div>
                <label htmlFor="n-valor" className={rotulo}>Valor (€ por mês)</label>
                <input id="n-valor" inputMode="decimal" value={novoValor} onChange={(e) => setNovoValor(e.target.value)} onKeyDown={(e) => e.key === "Enter" && adicionarCusto()} className={campo} />
              </div>
            </div>
            {erroCusto && <p className="mt-2 text-sm text-ambar-texto">{erroCusto}</p>}
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={adicionarCusto} className="inline-flex min-h-[44px] items-center rounded-full bg-azul px-5 text-base font-semibold text-white hover:bg-azul-escuro">Adicionar</button>
              <button type="button" onClick={() => { setAAdicionar(false); setErroCusto(""); }} className="inline-flex min-h-[44px] items-center rounded-full border border-linha bg-white px-5 text-base font-semibold text-tinta hover:bg-black/5">Cancelar</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAAdicionar(true)} className="mt-5 inline-flex min-h-[44px] items-center rounded-full border border-linha bg-white px-5 text-base font-semibold text-tinta hover:bg-black/5">Adicionar custo</button>
        )}
      </details>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Custos no ano" valor={custosMes * 12} nota={`${euros(custosMes)} por mês`} />
      </div>

      {opcao === 1 ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero legenda="Subscrições no ano" valor={subscricoesAno} nota={`Semestrais ${euros(subsSemestral)} + anuais ${euros(subsAnual)}`} />
            <Numero legenda="Fees de construção" valor={feesTotal} nota={`${qtd(consultoresFim1)} consultores, cobrados uma só vez`} />
            <Numero legenda="Total faturado no ano" valor={totalAno} nota={`Mensalidades em dezembro: ${euros(semCent * sem.fim + anuCent * anu.fim)} por mês`} />
            <Numero legenda="EBITDA" valor={ebitda1} nota={`${euros(Math.round(ebitda1 / 12))} por mês (média)`} tom={ebitda1 >= 0 ? "verde" : "vermelho"} />
          </div>
          <Cartao titulo="Por tipo de cliente">
            <div className="overflow-x-auto">
              <table className="numero w-full text-left text-sm">
                <thead>
                  <tr className="text-secundario">
                    <th className="py-2 pr-4 font-medium">Tipo</th>
                    <th className="py-2 pr-4 font-medium">Por mês</th>
                    <th className="py-2 pr-4 font-medium">Consultores em dezembro</th>
                    <th className="py-2 pr-4 font-medium">Subscrições no ano</th>
                    <th className="py-2 font-medium">Fees de construção</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  <tr>
                    <td className="py-2 pr-4 font-semibold text-tinta">Semestral<span className="block text-xs font-normal text-secundario">Mínimo de 6 meses</span></td>
                    <td className="py-2 pr-4 text-tinta">{euros(semCent)}</td>
                    <td className="py-2 pr-4 text-tinta">{qtd(sem.fim)}</td>
                    <td className="py-2 pr-4 text-tinta">{euros(subsSemestral)}</td>
                    <td className="py-2 text-tinta">{euros(feeCent * sem.fim)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-semibold text-tinta">Anual<span className="block text-xs font-normal text-secundario">12 meses</span></td>
                    <td className="py-2 pr-4 text-tinta">{euros(anuCent)}</td>
                    <td className="py-2 pr-4 text-tinta">{qtd(anu.fim)}</td>
                    <td className="py-2 pr-4 text-tinta">{euros(subsAnual)}</td>
                    <td className="py-2 text-tinta">{euros(feeCent * anu.fim)}</td>
                  </tr>
                  <tr className="font-semibold">
                    <td className="py-2 pr-4 text-tinta">Total</td>
                    <td className="py-2 pr-4 text-tinta"></td>
                    <td className="py-2 pr-4 text-tinta">{qtd(consultoresFim1)}</td>
                    <td className="py-2 pr-4 text-tinta">{euros(subscricoesAno)}</td>
                    <td className="py-2 text-tinta">{euros(feesTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Cartao>
          <p className="text-sm text-secundario">Valores sem IVA. Soma os dois tipos de cliente. Cada tipo tem os consultores a entrar mês a mês (janeiro com o número inicial, depois a média por mês) e paga a subscrição desde o mês em que entra; o fee é pago uma vez por cada consultor. O mínimo de 6 meses dos clientes semestrais pode passar para o ano seguinte e aqui só conta o ano. O EBITDA é o total faturado menos os custos do ano (custos mensais vezes 12).</p>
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
