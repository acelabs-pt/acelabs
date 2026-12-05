import SimboloAcao from "@/components/angariacoes/plano/SimboloAcao";
import { IconeMover } from "@/components/angariacoes/plano/IconesPlano";
import { DIAS_POR_BLOCO } from "@/lib/angariacao";

/** Legenda compacta da timeline, no lugar do texto explicativo. */
export default function LegendaPlano({ podeArrastar }: { podeArrastar: boolean }) {
  const itens = [
    { el: <SimboloAcao estado="feita" followUp={false} px={18} />, rotulo: "Concluída" },
    { el: <SimboloAcao estado="atraso" followUp={false} px={18} />, rotulo: "Em atraso" },
    { el: <SimboloAcao estado="planeada" followUp={false} px={18} />, rotulo: "Planeada" },
    { el: <SimboloAcao estado="planeada" followUp px={18} />, rotulo: "Follow up" },
  ];
  return (
    <div className="space-y-1.5 text-xs" style={{ color: "var(--p-texto2)" }}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
        {itens.map((x) => (
          <li key={x.rotulo} className="flex items-center gap-1.5">
            {x.el}
            {x.rotulo}
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-center gap-x-1.5">
        {podeArrastar && (
          <>
            <IconeMover tamanho={13} />
            <span>Arrasta uma ação pendente para a reagendar.</span>
          </>
        )}
        <span>Cada bloco corresponde a {DIAS_POR_BLOCO} dias.</span>
      </p>
    </div>
  );
}
