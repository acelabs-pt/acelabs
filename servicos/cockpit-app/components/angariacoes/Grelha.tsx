"use client";

import { useState } from "react";
import {
  ACOES_PADRAO,
  NOME_FOLLOW_UP,
  blocoAtual,
  blocoDeDia,
  emAtraso,
  type Acao,
  type Angariacao,
} from "@/lib/angariacao";

const FASES = ["1ª fase", "2ª fase", "3ª fase"];

// Ordem das linhas: follow ups (bandeiras), ações do desenho pela ordem do desenho, depois as do agente.
function nomesDasLinhas(acoes: Acao[]): string[] {
  const presentes = new Set(acoes.map((a) => a.nome));
  const doDesenho = ACOES_PADRAO.map((a) => a.nome).filter((n) => presentes.has(n));
  const extras = [...presentes].filter((n) => n !== NOME_FOLLOW_UP && !doDesenho.includes(n));
  return [...(presentes.has(NOME_FOLLOW_UP) ? [NOME_FOLLOW_UP] : []), ...doDesenho, ...extras];
}

// Agrupa blocos consecutivos (ex: de 6 em 6 para as fases, de 3 em 3 para os 30 dias).
function agrupar(blocos: number[], tamanho: number) {
  const grupos: { chave: number; span: number }[] = [];
  for (const b of blocos) {
    const chave = Math.floor((b - 1) / tamanho);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.chave === chave) ultimo.span++;
    else grupos.push({ chave, span: 1 });
  }
  return grupos;
}

function Bandeira({ feita }: { feita: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className={feita ? "text-white" : "text-red-600"}>
      <path d="M5 3v18h2v-7h11l-2-4 2-4H7V3z" />
    </svg>
  );
}

export default function Grelha({
  ang,
  acoes,
  editar,
  de,
  ate,
  onAbrir,
  onVazia,
  onMover,
}: {
  ang: Angariacao;
  acoes: Acao[];
  editar: boolean;
  de: number; // primeiro e último bloco visíveis (filtro de mês/trimestre)
  ate: number;
  onAbrir: (a: Acao) => void;
  onVazia: (nome: string, bloco: number) => void;
  onMover: (a: Acao, bloco: number) => void;
}) {
  const [arrastada, setArrastada] = useState<Acao | null>(null);
  const n = ang.duracao_dias / 10;
  const atual = blocoAtual(ang.inicio, ang.duracao_dias);
  const hoje = new Date();
  const linhas = nomesDasLinhas(acoes);
  const blocos = Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  // Mês e Trimestre (poucos blocos): a grelha ocupa a largura toda e as caixas esticam para o espaço que há,
  // com o conteúdo ao centro. No plano inteiro mantêm-se pequenas e quadradas, com deslize lateral.
  const largo = blocos.length <= 9;
  const caixa = largo ? "h-11 w-full md:h-14" : "h-9 w-9";
  const blocoVendido = ang.vendido_em
    ? Math.min(n, Math.max(1, Math.ceil(((new Date(ang.vendido_em + "T00:00:00").getTime() - new Date(ang.inicio + "T00:00:00").getTime()) / 86400000 + 1) / 10)))
    : null;

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <table className={`border-separate border-spacing-x-0.5 border-spacing-y-1 text-xs ${largo ? "w-full table-fixed" : ""}`}>
        <thead>
          <tr>
            <th className={`sticky left-0 z-10 bg-background ${largo ? "w-28 md:w-40" : ""}`} />
            {agrupar(blocos, 6).map((g) => (
              <th key={g.chave} colSpan={g.span} className="rounded-lg bg-ambar-fundo px-2 py-1 text-center font-semibold text-ambar-texto">
                {FASES[g.chave]}
              </th>
            ))}
          </tr>
          <tr>
            <th className={`sticky left-0 z-10 bg-background ${largo ? "w-28 md:w-40" : ""}`} />
            {agrupar(blocos, 3).map((g) => (
              <th key={g.chave} colSpan={g.span} className="rounded-lg bg-black/5 px-2 py-1 text-center font-medium text-secundario">
                {(g.chave + 1) * 30} dias
              </th>
            ))}
          </tr>
          <tr>
            <th className={`sticky left-0 z-10 bg-background ${largo ? "w-28 md:w-40" : ""}`} />
            {blocos.map((b) => (
              <th key={b} className={`h-5 min-w-9 rounded text-[0.625rem] font-medium ${b === atual ? "bg-azul text-white" : "text-secundario"}`}>
                {b === blocoVendido ? "Vendido" : b * 10}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((nome) => (
            <tr key={nome}>
              <th className="sticky left-0 z-10 max-w-32 bg-background pr-2 text-left text-[0.6875rem] font-semibold leading-tight text-tinta">
                {nome}
              </th>
              {blocos.map((b) => {
                // com follow ups semanais pode haver dois no mesmo bloco: mostra o primeiro por fazer e quantos são
                const doBloco = acoes.filter((x) => x.nome === nome && blocoDeDia(x.dia) === b).sort((x, y) => x.dia - y.dia);
                const a = doBloco.find((x) => !x.feita) ?? doBloco[0];
                if (!a) {
                  const alvo = arrastada !== null && arrastada.nome === nome;
                  return (
                    <td
                      key={b}
                      className={`p-0 ${alvo ? "rounded-lg ring-2 ring-azul/40" : ""}`}
                      onDragOver={(e) => alvo && e.preventDefault()}
                      onDrop={(e) => {
                        if (!alvo) return;
                        e.preventDefault();
                        onMover(arrastada, b);
                        setArrastada(null);
                      }}
                    >
                      {editar ? (
                        <button
                          onClick={() => onVazia(nome, b)}
                          aria-label={`Adicionar ${nome} ao bloco ${b}`}
                          className={`${caixa} rounded-lg border border-dashed border-black/20 text-secundario`}
                        >
                          +
                        </button>
                      ) : (
                        <div className={caixa} />
                      )}
                    </td>
                  );
                }
                const atrasada = emAtraso(ang, a, hoje);
                return (
                  <td key={b} className="relative p-0">
                    {doBloco.length > 1 && (
                      <span className="pointer-events-none absolute -right-0.5 -top-0.5 z-10 flex h-4 min-w-4 items-center justify-center rounded-full bg-tinta px-1 text-[0.5625rem] font-bold text-white">
                        {doBloco.length}
                      </span>
                    )}
                    <button
                      draggable={!a.feita}
                      onDragStart={() => setArrastada(a)}
                      onDragEnd={() => setArrastada(null)}
                      onClick={() => onAbrir(a)}
                      aria-label={`${a.nome}, bloco ${b}${a.feita ? ", feita" : ""}`}
                      className={`flex ${caixa} items-center justify-center rounded-lg ${
                        a.feita
                          ? "bg-verde text-tinta"
                          : atrasada
                          ? "bg-ambar-fundo ring-1 ring-ambar"
                          : a.follow_up
                          ? "bg-red-50"
                          : "bg-verde/10"
                      }`}
                    >
                      {a.follow_up ? (
                        <Bandeira feita={a.feita} />
                      ) : a.feita ? (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                          <path d="M5 12l4 4 10-10" />
                        </svg>
                      ) : (
                        <span className="block h-3 w-3 rounded-full border border-verde/60 bg-white" />
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
