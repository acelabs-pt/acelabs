"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSwipeNav } from "@/components/gestos/useGestos";

const ORDEM = ["/crm/compradores", "/crm/proprietarios"];

// Deslizar a lista de lado muda entre Compradores e Proprietários. Só nas duas listas (não nas fichas nem nos formulários).
export default function CrmSwipe({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const i = ORDEM.indexOf(pathname);
  const nav = useSwipeNav((sentido) => {
    const j = i + sentido;
    if (i >= 0 && j >= 0 && j < ORDEM.length) router.push(ORDEM[j]);
  });
  // Na entrada do CRM e nas duas listas, o fundo da página e os cartões seguem a pré-visualização da apresentação comercial
  // (fundo #0b0f17, cartões sem contorno; ver globals.css, data-pagina="crm"). As fichas e os formulários ficam como estão.
  const comFundoNovo = pathname === "/crm" || i >= 0;
  useEffect(() => {
    if (!comFundoNovo) return;
    document.body.dataset.pagina = "crm";
    return () => {
      delete document.body.dataset.pagina;
    };
  }, [comFundoNovo]);
  return (
    <div className="space-y-4" {...(i >= 0 ? nav : {})}>
      {children}
    </div>
  );
}
