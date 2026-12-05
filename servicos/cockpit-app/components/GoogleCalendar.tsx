"use client";

import { useEffect, useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";

// Cartão da Conta: ligar o Google Calendar, para as visitas passarem sozinhas para lá.
// Não aparece enquanto a base de dados não tiver migracao_google_calendar_sync.sql, nem na app das lojas
// (o Google recusa o login dentro de uma app; falta abrir no browser do sistema).
export default function GoogleCalendar() {
  const [estado, setEstado] = useState<"ativa" | "caiu" | "nao" | null>(null);
  const [aTratar, setATratar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("google") === "erro") setErro("Não ficou ligado. Tenta outra vez e aceita o acesso ao calendário.");
    sbBrowser()
      .rpc("google_estado")
      .then(({ data, error }) => setEstado(error ? null : ((data as "ativa" | "caiu" | null) ?? "nao")));
  }, []);

  async function pedir(acao: "ligar" | "desligar") {
    setATratar(true);
    setErro(null);
    const { data, error } = await sbBrowser().functions.invoke("google-calendar", { body: { acao } });
    if (error) setErro("Não foi possível. Tenta daqui a pouco.");
    else if (acao === "ligar") return void window.location.assign((data as { url: string }).url);
    else setEstado("nao");
    setATratar(false);
  }

  if (!estado) return null;
  const botao = "w-full rounded-xl py-3 text-base font-semibold disabled:opacity-50";
  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-white p-5" data-so-web>
      <h2 className="text-sm font-semibold text-tinta">Google Calendar</h2>
      <p className="text-sm text-secundario">
        {estado === "ativa"
          ? "Ligado. As visitas aparecem no calendário “Visitas Cockpit” do teu Google, cerca de um minuto depois de as marcares. Altera-as sempre no Cockpit."
          : estado === "caiu"
            ? "A ligação ao Google caiu e as visitas deixaram de passar. Liga outra vez."
            : "As visitas passam sozinhas para o teu Google Calendar. O Cockpit não vê os teus outros calendários."}
      </p>
      {estado !== "ativa" && (
        <button onClick={() => pedir("ligar")} disabled={aTratar} className={`${botao} bg-azul text-white`}>
          Ligar Google Calendar
        </button>
      )}
      {estado !== "nao" && (
        <button onClick={() => pedir("desligar")} disabled={aTratar} className={`${botao} border border-linha text-tinta`}>
          Desligar
        </button>
      )}
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
    </section>
  );
}
