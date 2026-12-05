"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { guardarEcra, lerEcra } from "@/lib/cacheEcra";
import { carregarDados } from "@/lib/painel";
import { carregarAngariacoes, carregarCompradores, carregarJanelaCalendario, carregarProprietarios, chaveCalendario, type VistaJanela } from "@/lib/ecras";
import { inicioDoDia } from "@/lib/datas";

// Pré-aquecimento: logo a seguir ao arranque, quando o telemóvel fica livre, a app vai buscar por trás as páginas e os
// dados dos outros separadores (Dashboard, CRM, Calendário, Angariações). O primeiro toque em cada um já abre com tudo,
// em vez de um esqueleto à espera do servidor e do Supabase. Um passo de cada vez e só em tempo livre, para não roubar
// fluidez ao ecrã que se está a usar. Repete ao voltar à app depois de uns minutos em segundo plano (os dados e as
// páginas guardadas envelhecem). Em poupança de dados ou sem rede não faz nada.
const ROTAS = ["/dashboard", "/crm", "/crm/compradores", "/crm/proprietarios", "/calendario", "/angariacoes"];
// As páginas pré-carregadas por inteiro valem 5 minutos no router do Next; ao fim de 4 em segundo plano volta a aquecer.
const VOLTAR_A_AQUECER_MS = 4 * 60 * 1000;
const ESPERA_INICIAL_MS = 1200;

type ComConexao = Navigator & { connection?: { saveData?: boolean } };

function tempoLivre(): Promise<void> {
  return new Promise((r) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => r(), { timeout: 1500 });
    else setTimeout(r, 200);
  });
}

function vistaDoCalendario(): VistaJanela | null {
  try {
    const v = localStorage.getItem("cockpit-cal-vista") ?? "mes";
    return v === "dia" || v === "semana" || v === "mes" ? v : null;
  } catch {
    return "mes";
  }
}

export default function Precarregar() {
  const router = useRouter();

  useEffect(() => {
    let cancelado = false;
    let aCorrer = false;
    let escondidaDesde = 0;

    async function aquecer(forcar: boolean) {
      if (aCorrer || cancelado) return;
      if (!navigator.onLine || (navigator as ComConexao).connection?.saveData) return;
      aCorrer = true;
      try {
        const aqui = window.location.pathname;
        // 1. As páginas (código e resposta do servidor), para a troca de separador ser imediata.
        for (const rota of ROTAS) {
          if (cancelado) return;
          if (rota === aqui) continue;
          await tempoLivre();
          router.prefetch(rota, { kind: "full" as PrefetchKind });
        }
        // 2. Os dados de cada separador, para a lista aparecer logo cheia. Só o que ainda não está em memória
        //    (ou tudo, ao voltar à app, para não abrir com dados de há muito tempo).
        const ref = inicioDoDia(new Date());
        const vista = vistaDoCalendario();
        const passos: [string, () => Promise<unknown>][] = [
          [
            "dashboard",
            async () => {
              const r = await carregarDados();
              if (typeof r !== "string") guardarEcra("dashboard", r);
            },
          ],
          ["compradores", carregarCompradores],
          ["proprietarios", carregarProprietarios],
          ["angariacoes", carregarAngariacoes],
        ];
        if (vista) passos.push([chaveCalendario(vista, ref), () => carregarJanelaCalendario(vista, ref)]);
        for (const [chave, fn] of passos) {
          if (cancelado) return;
          if (!forcar && lerEcra(chave) !== undefined) continue;
          // O ecrã aberto já carrega os seus próprios dados.
          if (chave === "dashboard" && aqui.startsWith("/dashboard")) continue;
          await tempoLivre();
          await fn().catch(() => {});
        }
      } finally {
        aCorrer = false;
      }
    }

    const t = setTimeout(() => aquecer(false), ESPERA_INICIAL_MS);

    function aoMudarVisibilidade() {
      if (document.visibilityState === "hidden") escondidaDesde = Date.now();
      else if (escondidaDesde && Date.now() - escondidaDesde > VOLTAR_A_AQUECER_MS) {
        escondidaDesde = 0;
        setTimeout(() => aquecer(true), ESPERA_INICIAL_MS);
      }
    }
    document.addEventListener("visibilitychange", aoMudarVisibilidade);

    return () => {
      cancelado = true;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [router]);

  return null;
}
