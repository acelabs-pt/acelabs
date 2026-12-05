import { DIAS_POR_BLOCO } from "@/lib/angariacao";

/**
 * Marcador do dia de hoje na timeline: etiqueta "Dia N" no topo, linha vertical tracejada por toda a timeline e um
 * fundo azul muito leve na coluna do bloco atual. A posição dentro do bloco é proporcional ao dia (o dia 16 fica a
 * 55% do bloco 11-20). Não recebe toques: cliques e arrastos passam para as ações por baixo.
 */
export default function IndicadorHoje({ coluna, dia }: { coluna: number; dia: number }) {
  const fracao = (((dia - 1) % DIAS_POR_BLOCO) + 0.5) / DIAS_POR_BLOCO;
  const esquerda = `${fracao * 100}%`;
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none rounded-lg" style={{ gridColumn: coluna, gridRow: "4 / -1", background: "var(--p-coluna-hoje)", zIndex: 0 }} />
      <div aria-hidden="true" className="pointer-events-none relative" style={{ gridColumn: coluna, gridRow: "4 / -1", zIndex: 1 }}>
        <span className="plano-linha-hoje absolute bottom-0 top-0" style={{ left: esquerda }} />
      </div>
      <div className="pointer-events-none relative" style={{ gridColumn: coluna, gridRow: 3, zIndex: 5 }}>
        <span
          className="plano-etiqueta-hoje absolute bottom-[3px] whitespace-nowrap rounded-full px-1.5 py-[1px] text-[0.625rem] font-semibold tabular-nums"
          style={{ left: esquerda, transform: "translateX(-50%)" }}
        >
          Dia {dia}
        </span>
      </div>
    </>
  );
}
