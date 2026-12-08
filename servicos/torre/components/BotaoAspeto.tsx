"use client";

import { Icone } from "./Navegacao";

/** Alterna entre o modo claro e o escuro (como o Aspeto do Cockpit); a escolha fica neste aparelho. */
export default function BotaoAspeto({ classeTexto, centrar }: { classeTexto: string; centrar: string }) {
  function alternar() {
    const escuro = document.documentElement.getAttribute("data-tema") !== "escuro";
    document.documentElement.setAttribute("data-tema", escuro ? "escuro" : "claro");
    try {
      localStorage.setItem("torre-tema", escuro ? "escuro" : "claro");
    } catch {
      /* sem armazenamento */
    }
  }
  return (
    <button type="button" onClick={alternar} title="Modo claro ou escuro" className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-secundario hover:bg-black/5 hover:text-tinta ${centrar}`}>
      <Icone tamanho={20}>
        <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
      </Icone>
      <span className={classeTexto}>Modo escuro</span>
    </button>
  );
}
