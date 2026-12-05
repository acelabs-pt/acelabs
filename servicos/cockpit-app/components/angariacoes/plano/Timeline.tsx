"use client";

import { useState } from "react";
import { ACOES_PADRAO, NOME_FOLLOW_UP, DIAS_POR_BLOCO, blocoAtual, blocoDeDia, diaDeHoje, type Acao, type Angariacao } from "@/lib/angariacao";
import SimboloAcao from "@/components/angariacoes/plano/SimboloAcao";
import CabecalhoFases from "@/components/angariacoes/plano/CabecalhoFases";
import IndicadorHoje from "@/components/angariacoes/plano/IndicadorHoje";
import { estadoAcao } from "@/components/angariacoes/plano/estado";

// Ordem das linhas: follow ups (bandeiras), ações do desenho pela ordem do desenho, depois as do agente.
function nomesDasLinhas(acoes: Acao[]): string[] {
  const presentes = new Set(acoes.map((a) => a.nome));
  const doDesenho = ACOES_PADRAO.map((a) => a.nome).filter((n) => presentes.has(n));
  const extras = [...presentes].filter((n) => n !== NOME_FOLLOW_UP && !doDesenho.includes(n));
  return [...(presentes.has(NOME_FOLLOW_UP) ? [NOME_FOLLOW_UP] : []), ...doDesenho, ...extras];
}

// Linhas da grelha: 1 fases, 2 períodos de 30 dias, 3 etiqueta do dia de hoje, 4 blocos; as ações começam na 5.
export const LINHA_ACOES = 5;

/**
 * Timeline do plano de comercialização. Mantém a estrutura (ações nas linhas, blocos de 10 dias nas colunas) e as
 * interações da grelha antiga: tocar abre a ação, arrastar uma ação por fazer para outro bloco da mesma linha
 * reagenda-a, e em edição os blocos vazios juntam a ação. Tudo sobre o fundo do cartão, sem células opacas.
 */
export default function Timeline({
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
  const n = ang.duracao_dias / DIAS_POR_BLOCO;
  const atual = blocoAtual(ang.inicio, ang.duracao_dias);
  const diaHoje = diaDeHoje(ang.inicio);
  const hoje = new Date();
  const linhas = nomesDasLinhas(acoes);
  const blocos = Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  // Mês e Trimestre (poucos blocos): ocupa a largura toda; no plano inteiro as colunas têm largura fixa e desliza-se.
  const largo = blocos.length <= 9;
  const px = largo ? 38 : 34;
  const blocoVendido = ang.vendido_em
    ? Math.min(n, Math.max(1, Math.ceil(((new Date(ang.vendido_em + "T00:00:00").getTime() - new Date(ang.inicio + "T00:00:00").getTime()) / 86400000 + 1) / 10)))
    : null;
  const col = (b: number) => b - de + 2; // coluna da grelha de um bloco (a 1 é a dos nomes)
  const mostrarHoje = !ang.vendido_em && atual != null && atual >= de && atual <= ate;
  // o véu atrás dos nomes fixos só aparece quando a timeline foi deslizada (parada, não há caixa nenhuma)
  const [deslizada, setDeslizada] = useState(false);

  return (
    <div className="plano-timeline -mx-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" data-deslizada={deslizada ? "1" : "0"} onScroll={(e) => setDeslizada(e.currentTarget.scrollLeft > 4)}>
      <div
        className="relative grid [--rotulo:7.5rem] md:[--rotulo:11rem]"
        style={{
          width: largo ? "100%" : "max-content",
          gridTemplateColumns: `var(--rotulo) repeat(${blocos.length}, ${largo ? "minmax(44px, 1fr)" : "42px"})`,
          gridTemplateRows: `auto auto ${mostrarHoje ? "22px" : "4px"} auto repeat(${linhas.length}, 46px)`,
        }}
      >
        {/* linhas verticais muito ténues por bloco, um pouco mais visíveis a cada 30 dias */}
        {blocos.slice(1).map((b) => (
          <div
            key={`v${b}`}
            aria-hidden="true"
            className="pointer-events-none"
            style={{ gridColumn: col(b), gridRow: `4 / -1`, borderLeft: `1px solid var(${(b - 1) % 3 === 0 ? "--p-linha-v-forte" : "--p-linha-v"})`, zIndex: 0 }}
          />
        ))}
        {/* separadores horizontais entre ações */}
        {linhas.slice(1).map((nome, j) => (
          <div
            key={`h${nome}`}
            aria-hidden="true"
            className="pointer-events-none"
            style={{ gridColumn: "1 / -1", gridRow: LINHA_ACOES + j + 1, borderTop: "1px solid var(--p-linha)", zIndex: 0 }}
          />
        ))}

        <CabecalhoFases blocos={blocos} col={col} atual={atual} diaHoje={diaHoje} duracao={ang.duracao_dias} blocoVendido={blocoVendido} />

        {mostrarHoje && <IndicadorHoje coluna={col(atual!)} dia={diaHoje} />}

        {linhas.map((nome, j) => {
          const linha = LINHA_ACOES + j;
          return [
            <div
              key={`r${nome}`}
              className={`flex items-center pr-2 text-[0.8125rem] font-medium leading-tight md:text-sm ${largo ? "" : "plano-rotulo-fixo sticky left-0"}`}
              style={{ gridColumn: 1, gridRow: linha, color: "var(--p-texto)", zIndex: 3 }}
            >
              {/* deixa partir a linha depois da barra (Fotografias/Vídeo) */}
              <span className="line-clamp-2">{nome.replace(/\//g, "/\u200b")}</span>
            </div>,
            ...blocos.map((b) => {
              // com follow ups semanais pode haver dois no mesmo bloco: mostra o primeiro por fazer e quantos são
              const doBloco = acoes.filter((x) => x.nome === nome && blocoDeDia(x.dia) === b).sort((x, y) => x.dia - y.dia);
              const a = doBloco.find((x) => !x.feita) ?? doBloco[0];
              const posicao = { gridColumn: col(b), gridRow: linha, zIndex: 2 } as const;
              if (!a) {
                const alvo = arrastada !== null && arrastada.nome === nome;
                return (
                  <div
                    key={`${nome}-${b}`}
                    className={`flex items-center justify-center ${alvo ? "plano-alvo" : ""}`}
                    style={posicao}
                    onDragOver={(e) => alvo && e.preventDefault()}
                    onDrop={(e) => {
                      if (!alvo) return;
                      e.preventDefault();
                      onMover(arrastada, b);
                      setArrastada(null);
                    }}
                  >
                    {editar && (
                      <button
                        onClick={() => onVazia(nome, b)}
                        aria-label={`Adicionar ${nome} ao bloco ${b}`}
                        className="plano-vazio grid place-items-center text-sm"
                        style={{ width: px, height: px, borderRadius: Math.round(px * 0.28) }}
                      >
                        +
                      </button>
                    )}
                  </div>
                );
              }
              const estado = estadoAcao(ang, a, hoje);
              return (
                <div key={`${nome}-${b}`} className="relative flex items-center justify-center" style={posicao}>
                  <button
                    draggable={!a.feita}
                    onDragStart={() => setArrastada(a)}
                    onDragEnd={() => setArrastada(null)}
                    onClick={() => onAbrir(a)}
                    aria-label={`${a.nome}, dias ${(b - 1) * DIAS_POR_BLOCO + 1} a ${b * DIAS_POR_BLOCO}, ${estado === "feita" ? "concluída" : estado === "atraso" ? "em atraso" : "planeada"}`}
                    className="relative rounded-[10px] active:scale-95 motion-safe:transition-transform"
                  >
                    <SimboloAcao estado={estado} followUp={a.follow_up} px={px} />
                    {doBloco.length > 1 && (
                      <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-tinta px-1 text-[0.5625rem] font-bold text-white">
                        {doBloco.length}
                      </span>
                    )}
                  </button>
                </div>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}
