"use client";

import { useEffect, useState } from "react";
import { linkGoogleCalendar } from "@/lib/googleCalendar";
import { pontoNoCalendario } from "@/lib/nativo";
import { sbBrowser } from "@/lib/supabase-browser";
import type { Tarefa } from "@/lib/types";
import { lerOpcoes } from "@/supabase/functions/_shared/visitas";

// Depois de agendar uma visita: perguntar se vai para o calendário pessoal. Google Calendar primeiro;
// quem não o usa (ou não consegue abrir) põe no calendário do próprio aparelho (iPhone, Android ou computador).
export default function JuntarCalendario({ t, onFechar }: { t: Tarefa; onFechar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  // Com o Google Calendar ligado a visita passa sozinha: não se pergunta (juntar à mão duplicava-a).
  const [perguntar, setPerguntar] = useState(false);

  useEffect(() => {
    sbBrowser()
      .rpc("google_opcoes")
      .then(({ data }) => (data && lerOpcoes(data).visitas ? onFechar() : setPerguntar(true)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function google() {
    await sbBrowser().from("tarefas").update({ google_calendar_em: new Date().toISOString() }).eq("id", t.id);
    window.open(linkGoogleCalendar(t), "_blank", "noopener");
    onFechar();
  }

  async function aparelho() {
    const e = await pontoNoCalendario(`/api/tarefas/${t.id}/calendario`);
    if (e) setErro(e);
    else onFechar();
  }

  if (!perguntar) return null;
  const botao = "w-full rounded-xl py-3 text-base font-semibold";
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={onFechar}>
      <div className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Juntar ao calendário">
        <div>
          <h3 className="text-lg font-semibold text-tinta">Juntar a visita ao teu calendário?</h3>
          <p className="truncate text-sm text-secundario">{t.titulo}</p>
        </div>
        <button onClick={google} className={`${botao} bg-azul text-white`}>
          Google Calendar
        </button>
        <button onClick={aparelho} className={`${botao} border border-linha text-tinta`}>
          Calendário do telemóvel
        </button>
        <p className="text-xs text-secundario">Se o Google Calendar não abrir, usa o calendário do telemóvel.</p>
        {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <button onClick={onFechar} className="w-full py-1 text-sm text-secundario">
          Agora não
        </button>
      </div>
    </div>
  );
}
