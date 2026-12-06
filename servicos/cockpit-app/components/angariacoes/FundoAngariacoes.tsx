"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Na lista das angariações e em cada angariação, o fundo da página e os cartões seguem a pré-visualização da apresentação
// comercial (fundo #0b0f17, cartões sem contorno; ver globals.css, data-pagina="angariacoes"). O relatório fica como está.
export default function FundoAngariacoes() {
  const relatorio = (usePathname() ?? "").endsWith("/relatorio");
  useEffect(() => {
    if (relatorio) return;
    document.body.dataset.pagina = "angariacoes";
    return () => {
      delete document.body.dataset.pagina;
    };
  }, [relatorio]);
  return null;
}
