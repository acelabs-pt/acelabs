"use client";

import { useState } from "react";
import { blocoDeDia, dataDoDia, DIAS_POR_BLOCO, type Acao, type Angariacao } from "@/lib/angariacao";
import { formatarDia } from "@/lib/datas";
import SimboloAcao from "@/components/angariacoes/plano/SimboloAcao";
import { estadoAcao, proximasAcoes } from "@/components/angariacoes/plano/estado";

const A_VISTA = 4;

/** O que fazer a seguir, sem ter de ler a timeline: em atraso, as do bloco atual e as próximas. */
export default function ProximasAcoes({
  ang,
  acoes,
  onConcluir,
  onAbrir,
}: {
  ang: Angariacao;
  acoes: Acao[];
  onConcluir: (a: Acao) => void;
  onAbrir: (a: Acao) => void;
}) {
  const [todas, setTodas] = useState(false);
  const hoje = new Date();
  const lista = ang.vendido_em ? [] : proximasAcoes(ang, acoes, hoje);
  const visiveis = todas ? lista : lista.slice(0, A_VISTA);

  return (
    <section aria-label="Próximas ações">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-sm font-semibold" style={{ color: "var(--p-texto)" }}>
          Próximas ações
        </h3>
        {lista.length > A_VISTA && (
          <button type="button" onClick={() => setTodas((x) => !x)} className="text-xs font-medium" style={{ color: "var(--p-texto2)" }}>
            {todas ? "Ver menos" : `Ver todas (${lista.length})`}
          </button>
        )}
      </div>
      {lista.length === 0 ? (
        <p className="py-1 text-xs" style={{ color: "var(--p-texto2)" }}>
          {ang.vendido_em ? "Angariação vendida: sem ações por fazer." : "Nada por fazer de momento."}
        </p>
      ) : (
        <ul className="plano-divisorias">
          {visiveis.map((a) => {
            const estado = estadoAcao(ang, a, hoje);
            const bloco = blocoDeDia(a.dia);
            const quando =
              estado === "atraso"
                ? `Em atraso · era até ${formatarDia(dataDoDia(ang.inicio, bloco * DIAS_POR_BLOCO - 1))}`
                : `Até ${formatarDia(dataDoDia(ang.inicio, bloco * DIAS_POR_BLOCO - 1))} · dias ${(bloco - 1) * DIAS_POR_BLOCO + 1} a ${bloco * DIAS_POR_BLOCO}`;
            return (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <button type="button" onClick={() => onAbrir(a)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Abrir ${a.nome}`}>
                  <SimboloAcao estado={estado} followUp={a.follow_up} px={30} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium" style={{ color: "var(--p-texto)" }}>
                      {a.nome}
                    </span>
                    <span className="block truncate text-xs" style={{ color: estado === "atraso" ? "var(--p-laranja)" : "var(--p-texto2)" }}>
                      {quando}
                    </span>
                  </span>
                </button>
                <button type="button" onClick={() => onConcluir(a)} className="plano-botao-concluir shrink-0 rounded-full px-3 py-1 text-xs font-medium">
                  Concluir
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
