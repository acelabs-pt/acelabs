"use client";

import { useState } from "react";
import { euros, paraCentimos } from "@/lib/dinheiro";
import { Cartao, Numero, campo, rotulo } from "@/components/ui";

/** Valor escrito à mão em euros ("1.234,56", "150") para cêntimos; vazio ou inválido conta como 0. */
const cent = (t: string) => Math.max(0, paraCentimos(t) ?? 0);

export default function Simulador() {
  const [consultores, setConsultores] = useState("20");
  const [mensal, setMensal] = useState("150");
  const [fee, setFee] = useState("800");

  const n = Math.max(0, Math.floor(Number(consultores.replace(",", ".")) || 0));
  const mensalCent = cent(mensal);
  const feeCent = cent(fee);

  const subscricaoAnoPorConsultor = mensalCent * 12;
  const subscricoesAno = subscricaoAnoPorConsultor * n;
  const feesTotal = feeCent * n;
  const totalAno = subscricoesAno + feesTotal;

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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Subscrição anual por consultor" valor={subscricaoAnoPorConsultor} nota="12 meses" />
        <Numero legenda={`Subscrições no ano (${n} consultores)`} valor={subscricoesAno} />
        <Numero legenda="Fees de construção" valor={feesTotal} nota="Cobrados uma só vez" />
        <Numero legenda="Total faturado no ano" valor={totalAno} nota={`Mensalidades por mês: ${euros(mensalCent * n)}`} />
      </div>

      <p className="text-sm text-secundario">Valores sem IVA. Assume todos os consultores a pagar os 12 meses e o fee pago por cada um no ano. Não conta custos nem perdas.</p>
    </>
  );
}
