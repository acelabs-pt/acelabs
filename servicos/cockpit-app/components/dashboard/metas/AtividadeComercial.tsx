"use client";

import { fmtNum } from "@/lib/metricas";
import SimboloAtividade from "@/components/dashboard/metas/SimboloAtividade";
import GrelhaConquistas from "@/components/dashboard/metas/GrelhaConquistas";
import { IconeTrofeu } from "@/components/dashboard/metas/IconesMetas";
import { fmtMeta, fmtPct, progresso, useCelebracao, useMontado } from "@/components/dashboard/metas/progresso";

// Até 6 símbolos: grandes; de 7 a 20: compactos; mais de 20: grelha de quadrados.
const MAX_GRANDES = 6;
const MAX_COMPACTOS = 20;

/**
 * Uma atividade comercial (visitas, pré-angariações, transações) como conjunto de conquistas.
 * Um único componente para os quatro períodos: a forma escolhe-se pela quantidade de símbolos.
 * Os verdes são só o que a lógica das metas já conta como realizado (recebido em `feito`).
 */
export default function AtividadeComercial({
  nome,
  icone,
  feito,
  meta,
  periodo,
}: {
  nome: string;
  icone: (px: number) => React.ReactNode;
  feito: number;
  meta: number | null;
  periodo: string;
}) {
  const p = progresso(feito, meta);
  const montado = useMontado(periodo);
  const celebrar = useCelebracao(p.atingido, `${nome}:${periodo}`);
  // antes do primeiro fotograma ficam todos cinzentos, para se ver a passagem a verde
  const verdes = montado ? Math.min(p.total, Math.floor(feito)) : 0;
  const forma = p.total <= MAX_GRANDES ? "grande" : p.total <= MAX_COMPACTOS ? "compacto" : "grelha";
  const rotulo = `${nome}: ${fmtNum(feito)}${p.definida ? ` de ${fmtMeta(meta as number)}` : ""}`;

  return (
    <div className={`py-3 first:pt-0 last:pb-0 ${celebrar ? "metas-celebrar rounded-xl" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium" style={{ color: "var(--m-texto)" }}>
          <span className="shrink-0 self-center text-[color:var(--m-azul-icone)]">{icone(15)}</span>
          <span className="truncate">{nome}</span>
        </p>
        <p className="shrink-0 text-sm tabular-nums" style={{ color: "var(--m-texto2)" }}>
          <b className="font-semibold" style={{ color: "var(--m-texto)" }}>
            {fmtNum(feito)}
          </b>
          {p.definida ? ` / ${fmtMeta(meta as number)}` : ""}
        </p>
      </div>

      {p.total > 0 && (
        <div className="mt-2.5">
          {forma === "grelha" ? (
            <GrelhaConquistas total={p.total} realizados={verdes} rotulo={rotulo} />
          ) : (
            <div className={`flex flex-wrap ${forma === "grande" ? "gap-2" : "gap-[5px]"}`} role="img" aria-label={rotulo}>
              {Array.from({ length: p.total }, (_, i) => (
                <SimboloAtividade key={i} icone={icone} realizado={i < verdes} tamanho={forma} atraso={Math.min(i * 45, 450)} />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-2 flex items-center justify-between gap-3 text-xs">
        {!p.definida ? (
          <span style={{ color: "var(--m-texto2)" }}>Sem objetivo definido</span>
        ) : p.atingido ? (
          <span className="flex items-center gap-1 font-medium" style={{ color: "var(--m-verde)" }}>
            <IconeTrofeu tamanho={13} />
            Objetivo atingido
          </span>
        ) : (
          <span style={{ color: "var(--m-texto2)" }}>
            {p.faltam === 1 ? "Falta 1" : `Faltam ${p.faltam}`}
          </span>
        )}
        {p.pct != null && (
          <span className="font-semibold tabular-nums" style={{ color: p.atingido ? "var(--m-verde)" : "var(--m-texto2)" }}>
            {fmtPct(p.pct)}
          </span>
        )}
      </div>
    </div>
  );
}
