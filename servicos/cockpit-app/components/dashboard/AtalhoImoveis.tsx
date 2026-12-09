"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ContornoVetorial from "@/components/ContornoVetorial";
import { NOTA_MINIMA } from "@/lib/mercado";
import { ESTADOS_A_PROCURAR } from "@/lib/oportunidades";
import { sbBrowser } from "@/lib/supabase-browser";

// Um toque do Dashboard até à lista de anúncios para os compradores, com quantos há por ver.
export default function AtalhoImoveis() {
  const [porVer, setPorVer] = useState<number | null>(null);
  useEffect(() => {
    sbBrowser()
      .from("sugestoes_mercado")
      .select("id, compradores!inner(estado)", { count: "exact", head: true })
      .eq("estado", "nova")
      .in("compradores.estado", ESTADOS_A_PROCURAR)
      .or(`nota.is.null,nota.gte.${NOTA_MINIMA}`)
      .then(({ count }) => setPorVer(count ?? 0));
  }, []);

  return (
    <Link
      href="/imoveis"
      className="cartao-dashboard cartao-vidro flex items-center gap-3 rounded-2xl border border-linha bg-white px-4 py-3.5 shadow-[0_2px_14px_rgba(20,50,100,0.06)] transition-transform active:scale-[0.98]"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[rgb(var(--c-azul-escuro))] to-[rgb(var(--c-azul))] text-white shadow-[0_6px_18px_-4px_rgba(10,132,255,0.7)]">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3M8 11.5l3-2.5 3 2.5V14H8z" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-tinta">Procurar imóveis</span>
        <span className="block truncate text-xs text-secundario">Anúncios para os teus compradores</span>
      </span>
      {!!porVer && (
        <span className="shrink-0 rounded-full bg-azul px-2.5 py-1 text-xs font-bold text-white" aria-label={`${porVer} por ver`}>
          {porVer > 99 ? "99+" : porVer}
        </span>
      )}
      <ContornoVetorial />
    </Link>
  );
}
