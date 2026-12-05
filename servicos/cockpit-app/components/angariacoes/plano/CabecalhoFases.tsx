import { DIAS_POR_BLOCO } from "@/lib/angariacao";

// Cada fase são 60 dias (6 blocos de 10) e cada período 30 dias (3 blocos), como na grelha antiga.
const BLOCOS_POR_FASE = 6;
const BLOCOS_POR_PERIODO = 3;

// Agrupa blocos consecutivos e guarda onde começa cada grupo.
function agrupar(blocos: number[], tamanho: number) {
  const grupos: { chave: number; inicio: number; span: number }[] = [];
  for (const b of blocos) {
    const chave = Math.floor((b - 1) / tamanho);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.chave === chave) ultimo.span++;
    else grupos.push({ chave, inicio: b, span: 1 });
  }
  return grupos;
}

/**
 * Cabeçalho da timeline (linhas 1, 2 e 4 da grelha; a 3 é a da etiqueta do dia de hoje): fases, períodos de 30 dias e blocos de 10 dias, só os que o contrato tem.
 * Fase atual em azul translúcido; as futuras em cinzento-azulado subtil; as anteriores discretas.
 */
export default function CabecalhoFases({
  blocos,
  col,
  atual,
  diaHoje,
  duracao,
  blocoVendido,
}: {
  blocos: number[];
  col: (b: number) => number;
  atual: number | null;
  diaHoje: number;
  duracao: number;
  blocoVendido: number | null;
}) {
  // sem bloco atual: antes do início todas as fases são futuras, depois do fim todas são anteriores
  const faseAtual = atual != null ? Math.floor((atual - 1) / BLOCOS_POR_FASE) : diaHoje < 1 ? -1 : Infinity;
  const periodoAtual = atual != null ? Math.floor((atual - 1) / BLOCOS_POR_PERIODO) : null;

  return (
    <>
      {agrupar(blocos, BLOCOS_POR_FASE).map((g) => {
        const estado = g.chave === faseAtual ? "atual" : g.chave < faseAtual ? "anterior" : "futura";
        return (
          <div key={`f${g.chave}`} className="px-[2px] pb-1" style={{ gridColumn: `${col(g.inicio)} / span ${g.span}`, gridRow: 1, zIndex: 2 }}>
            <div className="plano-fase truncate rounded-lg px-2 py-1 text-center text-[0.6875rem] font-semibold" data-estado={estado}>
              {g.chave + 1}ª fase
            </div>
          </div>
        );
      })}
      {agrupar(blocos, BLOCOS_POR_PERIODO).map((g) => {
        const fimDias = Math.min((g.chave + 1) * BLOCOS_POR_PERIODO * DIAS_POR_BLOCO, duracao);
        const eAtual = g.chave === periodoAtual;
        return (
          <div key={`p${g.chave}`} className="px-[2px] pb-1" style={{ gridColumn: `${col(g.inicio)} / span ${g.span}`, gridRow: 2, zIndex: 2 }}>
            <div
              className="truncate rounded-md py-0.5 text-center text-[0.6875rem] font-medium"
              style={{ background: "var(--p-pilula)", color: eAtual ? "var(--p-texto)" : "var(--p-texto2)" }}
            >
              {fimDias} dias
            </div>
          </div>
        );
      })}
      {blocos.map((b) => (
        <div
          key={`b${b}`}
          className="pb-1 text-center text-[0.625rem] tabular-nums"
          style={{
            gridColumn: col(b),
            gridRow: 4,
            zIndex: 2,
            color: b === atual ? "var(--p-azul-claro)" : "var(--p-texto2)",
            fontWeight: b === atual ? 700 : 500,
          }}
        >
          {b === blocoVendido ? "Vendido" : b * DIAS_POR_BLOCO}
        </div>
      ))}
    </>
  );
}
