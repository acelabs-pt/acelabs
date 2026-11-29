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
  const [consultores, setConsultores] = useState("20");
  const [mensal, setMensal] = useState("150");
  const [fee, setFee] = useState("800");
  const [custos, setCustos] = useState(CUSTOS_FIXOS.map((c) => c.valor));
  const [outros, setOutros] = useState(Array.from({ length: OUTROS }, () => ({ nome: "", valor: "" })));

  const n = Math.max(0, Math.floor(Number(consultores.replace(",", ".")) || 0));
  const mensalCent = cent(mensal);
  const feeCent = cent(fee);

  const subscricaoAnoPorConsultor = mensalCent * 12;
  const subscricoesAno = subscricaoAnoPorConsultor * n;
  const feesTotal = feeCent * n;
  const totalAno = subscricoesAno + feesTotal;
  const custosMes = custos.reduce((x, v) => x + cent(v), 0) + outros.reduce((x, o) => x + cent(o.valor), 0);

  return (
    <>
      <Cartao titulo="Pressupostos">
        <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
          <div>
            <label htmlFor="s-consultores" className={rotulo}>Número de consultores</label>
            <input id="s-consultores" inputMode="numeric" value={consultores} onChange={(e) => setConsultores(e.target.value)} className={campo} />
          </div>
          <div>
            <label htmlFor="s-mensal" className={rotulo}>Subscrição mensal (€, sem IVA)</label>
            <input id="s-mensal" inputMode="decimal" value={mensal} onChange={(e) => setMensal(e.target.value)} className={campo} />
          </div>
          <div>
            <label htmlFor="s-fee" className={rotulo}>Fee de construção do cockpit (€ por consultor, sem IVA)</label>
            <input id="s-fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} className={campo} />
          </div>
        </div>
      </Cartao>

      <Cartao titulo="Custos mensais">
        <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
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
      </Cartao>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Custos por mês" valor={custosMes} nota="Soma de todos os custos acima" />
        <Numero legenda="Custos no ano" valor={custosMes * 12} nota="12 meses" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Subscrição anual por consultor" valor={subscricaoAnoPorConsultor} nota="12 meses" />
        <Numero legenda={`Subscrições no ano (${n} consultores)`} valor={subscricoesAno} />
        <Numero legenda="Fees de construção" valor={feesTotal} nota="Cobrados uma só vez" />
        <Numero legenda="Total faturado no ano" valor={totalAno} nota={`Mensalidades por mês: ${euros(mensalCent * n)}`} />
      </div>

      <p className="text-sm text-secundario">Valores sem IVA. Assume todos os consultores a pagar os 12 meses e o fee pago por cada um no ano. Os custos mensais são mostrados à parte e não são descontados ao total faturado.</p>
    </>
  );
}
