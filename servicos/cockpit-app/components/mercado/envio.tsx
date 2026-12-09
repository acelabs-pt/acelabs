"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { registarEnvio } from "@/lib/mercado-envio";
import type { ImovelMercado } from "@/lib/mercado";
import { sbBrowser } from "@/lib/supabase-browser";

// Enviar abre o WhatsApp e sai da app. Só fica "enviado" quando o agente volta e diz que enviou mesmo.
// A pergunta guarda-se na sessão do browser, para aparecer mesmo que o iPhone recarregue a página ao voltar.
export type EnvioPendente = {
  compradorId: string;
  nome: string;
  ids: string[]; // sugestões a marcar como enviadas (com as repetidas do mesmo imóvel)
  imoveis: Pick<ImovelMercado, "link" | "titulo" | "preco">[];
  quando: number;
};

const CHAVE = "cockpit-envio-pendente";
const VALIDADE = 3 * 3600e3;

function ler(): EnvioPendente | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(CHAVE) ?? "null") as EnvioPendente | null;
    return p && Date.now() - p.quando < VALIDADE ? p : null;
  } catch {
    return null;
  }
}

const curto = (t: string | null) => {
  const s = (t ?? "este imóvel").trim();
  return s.length > 48 ? s.slice(0, 46).trimEnd() + "…" : s;
};

/** `depois` corre quando o agente confirma (para recarregar e avisar). */
export function useEnvioPendente(depois: (p: EnvioPendente) => void) {
  const [pergunta, setPergunta] = useState<EnvioPendente | null>(null);
  const [aGravar, setAGravar] = useState(false);
  const saiu = useRef(false);
  const depoisRef = useRef(depois);
  depoisRef.current = depois;

  useEffect(() => {
    const p = ler();
    if (p) setPergunta(p); // voltou e a página recarregou
    const mudou = () => {
      if (document.visibilityState === "hidden") {
        if (ler()) saiu.current = true;
        return;
      }
      if (saiu.current) {
        saiu.current = false;
        const q = ler();
        if (q) setPergunta(q);
      }
    };
    document.addEventListener("visibilitychange", mudou);
    return () => document.removeEventListener("visibilitychange", mudou);
  }, []);

  const pedir = useCallback((p: Omit<EnvioPendente, "quando">) => {
    const completo = { ...p, quando: Date.now() };
    sessionStorage.setItem(CHAVE, JSON.stringify(completo));
    setPergunta(null);
    // no computador o WhatsApp abre noutro separador e a página pode não sair de vista: pergunta-se na mesma
    setTimeout(() => {
      if (document.visibilityState === "visible" && !saiu.current && ler()?.quando === completo.quando) setPergunta(completo);
    }, 2500);
  }, []);

  async function responder(sim: boolean) {
    const p = pergunta;
    sessionStorage.removeItem(CHAVE);
    if (!p || !sim) return setPergunta(null);
    setAGravar(true);
    await sbBrowser().from("sugestoes_mercado").update({ estado: "enviada" }).in("id", p.ids);
    for (const i of p.imoveis) await registarEnvio(p.compradorId, i);
    setAGravar(false);
    setPergunta(null);
    depoisRef.current(p);
  }

  const primeiro = pergunta?.nome.split(" ")[0] ?? "";
  const elemento = pergunta && (
    <div className="print:hidden fixed inset-x-0 bottom-[calc(8.5rem+var(--fundo))] z-50 flex justify-center px-4 md:bottom-6">
      <div role="dialog" aria-label="Confirmar envio" className="anim-toast w-full max-w-md rounded-2xl bg-tinta p-4 text-white shadow-lg shadow-black/25">
        <p className="text-sm">
          {pergunta.imoveis.length === 1 ? (
            <>
              Enviaste <b>{curto(pergunta.imoveis[0].titulo)}</b> a {primeiro}?
            </>
          ) : (
            <>
              Enviaste os <b>{pergunta.imoveis.length} imóveis</b> a {primeiro}?
            </>
          )}
        </p>
        <div className="mt-3 flex gap-2">
          <button onClick={() => responder(true)} disabled={aGravar} className="min-h-[44px] flex-1 rounded-full bg-white text-sm font-semibold text-tinta disabled:opacity-60">
            {aGravar ? "A guardar…" : "Sim, enviei"}
          </button>
          <button onClick={() => responder(false)} disabled={aGravar} className="min-h-[44px] flex-1 rounded-full bg-white/15 text-sm font-semibold text-white">
            Não
          </button>
        </div>
      </div>
    </div>
  );

  return { pedir, elemento };
}
