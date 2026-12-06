"use client";

import { useEffect, useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";
import { lerOpcoes, type Opcoes } from "@/supabase/functions/_shared/visitas";

const CATEGORIAS = [
  ["visitas", "Visitas"],
  ["escrituras", "Escrituras e CPCV"],
  ["marcacoes", "Outras marcações"],
  ["tarefas", "Tarefas e follow ups"],
] as const;

// Cartão da Conta: ligar o Google Calendar, para as visitas passarem sozinhas para lá.
// Não aparece enquanto a base de dados não tiver migracao_google_calendar_sync.sql.
// Também aparece na app das lojas: o Google recusa o login dentro do WebView, mas o endereço do Google não está em
// allowNavigation (capacitor.config.ts), por isso abre no browser do telemóvel; ao voltar à app o estado é relido.
export default function GoogleCalendar() {
  const [estado, setEstado] = useState<"ativa" | "caiu" | "nao" | null>(null);
  const [aTratar, setATratar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("google") === "erro") setErro("Não ficou ligado. Tenta outra vez e aceita o acesso ao calendário.");
    const ler = () => {
      sbBrowser()
        .rpc("google_estado")
        .then(({ data, error }) => setEstado(error ? null : ((data as "ativa" | "caiu" | null) ?? "nao")));
      sbBrowser()
        .rpc("google_opcoes")
        .then(({ data }) => data && setOpcoes(lerOpcoes(data)));
    };
    ler();
    // Na app das lojas a autorização faz-se no browser do telemóvel: ao voltar, relê.
    const aoVoltar = () => document.visibilityState === "visible" && ler();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, []);

  async function guardar(novas: Opcoes) {
    const antes = opcoes;
    setOpcoes(novas);
    setErro(null);
    const { error } = await sbBrowser().rpc("google_guardar_opcoes", { p: novas });
    if (error) {
      setOpcoes(antes);
      setErro("Não foi possível guardar. Tenta outra vez.");
    }
  }

  async function pedir(acao: "ligar" | "desligar") {
    setATratar(true);
    setErro(null);
    const { data, error } = await sbBrowser().functions.invoke("google-calendar", { body: { acao } });
    if (error) setErro("Não foi possível. Tenta daqui a pouco.");
    else if (acao === "ligar") return void window.location.assign((data as { url: string }).url); // na app das lojas o Capacitor abre-o no browser do telemóvel
    else setEstado("nao");
    setATratar(false);
  }

  if (!estado) return null;
  const botao = "w-full rounded-xl py-3 text-base font-semibold disabled:opacity-50";
  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-white p-5">
      <h2 className="text-sm font-semibold text-tinta">Google Calendar</h2>
      <p className="text-sm text-secundario">
        {estado === "ativa"
          ? "Ligado. O que escolheres aparece no calendário “Visitas Cockpit” do teu Google, cerca de um minuto depois. Altera sempre no Cockpit."
          : estado === "caiu"
            ? "A ligação ao Google caiu e as visitas deixaram de passar. Liga outra vez."
            : "As tuas visitas passam sozinhas para o teu Google Calendar. O Cockpit não vê os teus outros calendários."}
      </p>
      {estado === "ativa" && opcoes && (
        <div className="space-y-3">
          <fieldset className="space-y-1">
            <legend className="text-sm font-semibold text-tinta">O que passa sozinho</legend>
            {CATEGORIAS.map(([chave, nome]) => (
              <label key={chave} className="flex min-h-11 items-center justify-between gap-3 text-sm text-tinta">
                {nome}
                <input type="checkbox" className="h-5 w-5" checked={opcoes[chave]} onChange={(e) => guardar({ ...opcoes, [chave]: e.target.checked })} />
              </label>
            ))}
          </fieldset>
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-tinta">
            Aviso do Google
            <select className="rounded-xl border border-linha bg-white px-3 py-2 text-sm" value={opcoes.aviso} onChange={(e) => guardar({ ...opcoes, aviso: Number(e.target.value) })}>
              <option value={0}>Nenhum</option>
              <option value={30}>30 minutos antes</option>
              <option value={60}>1 hora antes</option>
              <option value={1440}>Na véspera</option>
            </select>
          </label>
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-tinta">
            Telefone do cliente no evento
            <input type="checkbox" className="h-5 w-5" checked={opcoes.telefone} onChange={(e) => guardar({ ...opcoes, telefone: e.target.checked })} />
          </label>
        </div>
      )}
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
