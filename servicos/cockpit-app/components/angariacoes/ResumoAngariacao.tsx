"use client";

import { useEffect, useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";
import { dataLocal, diaDeHoje, type Angariacao } from "@/lib/angariacao";
import { inicioDoDia } from "@/lib/datas";
import { IconeCalendarioDias, IconeCasa, IconeDocumento } from "@/components/angariacoes/plano/IconesPlano";
import ContornoVetorial from "@/components/ContornoVetorial";

// Contagens de uma tabela (0 se a tabela ainda não existir)
async function contar(tabela: string, coluna: string | null, angariacaoId: string, ateHoje = false): Promise<number> {
  let q = sbBrowser().from(tabela).select("id", { count: "exact", head: true }).eq("angariacao_id", angariacaoId);
  if (coluna) q = q.not(coluna, "is", null);
  // visitas marcadas para depois de hoje ainda não são visitas realizadas
  if (coluna && ateHoje) q = q.lte(coluna, new Date().toLocaleDateString("sv-SE"));
  const { count, error } = await q;
  return error ? 0 : count ?? 0;
}

// Dias de mercado, visitas e propostas, no topo da angariação. "versao" muda quando se regista algo.
export default function ResumoAngariacao({ ang, versao }: { ang: Angariacao; versao: number }) {
  const [visitas, setVisitas] = useState<number | null>(null);
  const [propostas, setPropostas] = useState<number | null>(null);

  useEffect(() => {
    let ativo = true;
    (async () => {
      const [v1, v2, p1, p2] = await Promise.all([
        contar("comprador_imoveis", "visitado_em", ang.id, true),
        contar("visitas_externas", null, ang.id),
        contar("comprador_imoveis", "proposta_em", ang.id),
        contar("propostas_externas", null, ang.id),
      ]);
      if (!ativo) return;
      setVisitas(v1 + v2);
      setPropostas(p1 + p2);
    })();
    return () => {
      ativo = false;
    };
  }, [ang.id, versao]);

  const inicio = dataLocal(ang.inicio);
  const fim = ang.vendido_em ? dataLocal(ang.vendido_em) : inicioDoDia(new Date());
  const dias = Math.max(0, Math.round((fim.getTime() - inicio.getTime()) / 86400000) + 1);
  const naoComecou = !ang.vendido_em && diaDeHoje(ang.inicio) < 1;

  const quadros = [
    {
      rotulo: "Dias de mercado",
      icone: <IconeCalendarioDias tamanho={15} />,
      valor: naoComecou ? "0" : String(dias),
      nota: ang.vendido_em ? "até à venda" : naoComecou ? "ainda não começou" : `de ${ang.duracao_dias} do contrato`,
    },
    { rotulo: "Visitas", icone: <IconeCasa tamanho={15} />, valor: visitas == null ? "-" : String(visitas), nota: null },
    { rotulo: "Propostas", icone: <IconeDocumento tamanho={15} />, valor: propostas == null ? "-" : String(propostas), nota: null },
  ];

  return (
    // um só cartão com as três medidas lado a lado, separadas por linhas verticais finas
    <div className="quadro-glossy cartao-vidro grid grid-cols-3 divide-x divide-linha rounded-2xl py-3">
      {quadros.map((q) => (
        <div key={q.rotulo} className="flex min-w-0 flex-col px-3">
          <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-secundario">
            <span className="plano-icone-azul shrink-0">{q.icone}</span>
            <span className="truncate">{q.rotulo}</span>
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-tinta">{q.valor}</p>
          {/* a mesma altura nos três, com ou sem nota */}
          <p className={`min-h-[1.1em] text-[0.6875rem] text-secundario ${q.nota ? "" : "invisible"}`}>{q.nota ?? "-"}</p>
        </div>
      ))}
      <ContornoVetorial />
    </div>
  );
}
