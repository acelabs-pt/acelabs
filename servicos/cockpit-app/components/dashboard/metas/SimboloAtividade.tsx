// Um símbolo de atividade (uma visita, uma pré-angariação, uma transação): cinzento por realizar, verde quando realizado.
export default function SimboloAtividade({
  icone,
  realizado,
  tamanho,
  atraso = 0,
}: {
  /** recebe o tamanho do ícone em px */
  icone: (px: number) => React.ReactNode;
  realizado: boolean;
  tamanho: "grande" | "compacto";
  /** atraso da transição (ms), para os símbolos acenderem em sequência */
  atraso?: number;
}) {
  const grande = tamanho === "grande";
  return (
    <span
      className={`metas-simbolo grid shrink-0 place-items-center ${grande ? "h-[46px] w-[46px] rounded-[14px]" : "h-7 w-7 rounded-[9px]"}`}
      data-realizado={realizado ? "1" : "0"}
      style={{ transitionDelay: `${atraso}ms` }}
    >
      {icone(grande ? 22 : 15)}
    </span>
  );
}
