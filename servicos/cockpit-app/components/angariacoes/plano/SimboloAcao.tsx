import { IconeBandeira, IconeExclamacao, IconeVisto } from "@/components/angariacoes/plano/IconesPlano";
import type { EstadoAcao } from "@/components/angariacoes/plano/estado";

/**
 * Símbolo de uma ação (mesma linguagem das conquistas das Metas): quadrado de cantos arredondados com um sinal ao centro.
 * Feita: verde com visto; em atraso: laranja com exclamação; planeada: cinzento-azulado com um círculo vazio.
 * Follow up: bandeira, com a cor do estado (azul quando planeado).
 */
export default function SimboloAcao({ estado, followUp, px = 36 }: { estado: EstadoAcao; followUp: boolean; px?: number }) {
  const icone = Math.round(px * 0.44);
  return (
    <span
      className="plano-simbolo grid shrink-0 place-items-center"
      data-estado={estado}
      data-follow={followUp ? "1" : "0"}
      style={{ width: px, height: px, borderRadius: Math.round(px * 0.28) }}
    >
      {followUp ? (
        <IconeBandeira tamanho={icone} traco={2.2} />
      ) : estado === "feita" ? (
        <IconeVisto tamanho={icone} traco={2.6} />
      ) : estado === "atraso" ? (
        <IconeExclamacao tamanho={icone} traco={2.6} />
      ) : (
        <span className="block rounded-full" style={{ width: Math.round(px * 0.3), height: Math.round(px * 0.3), border: "1.5px solid currentColor" }} />
      )}
    </span>
  );
}
