"use client";

import { useEffect, useRef } from "react";
import { MOTIVOS_DESCARTE } from "@/lib/mercado";
import { sbBrowser } from "@/lib/supabase-browser";

// Depois de remover um anúncio: porque não serve, num toque. O motivo vai para a IA nas avaliações seguintes deste
// comprador (ver app/api/mercado/sugerir). Responder é opcional: o painel fecha-se sozinho.
export default function PainelRemovido({ ids, onDesfazer, onFechar }: { ids: string[]; onDesfazer: () => void; onFechar: () => void }) {
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const t = setTimeout(() => fechar.current(), 10000);
    return () => clearTimeout(t);
  }, [ids]);

  async function escolher(motivo: string) {
    fechar.current();
    await sbBrowser().from("sugestoes_mercado").update({ motivo_descarte: motivo }).in("id", ids);
  }

  return (
    <div className="print:hidden fixed inset-x-0 bottom-[calc(8.5rem+var(--fundo))] z-50 flex justify-center px-4 md:bottom-6">
      <div role="dialog" aria-label="Porque não serve" className="anim-toast w-full max-w-md rounded-2xl bg-tinta p-4 text-white shadow-lg shadow-black/25">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">Removido. Porque não serve?</p>
          <button onClick={onDesfazer} className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold">
            Desfazer
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {MOTIVOS_DESCARTE.map((m) => (
            <button key={m} onClick={() => escolher(m)} className="min-h-[36px] rounded-full bg-white px-3.5 text-sm font-semibold text-tinta">
              {m}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
