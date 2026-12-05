"use client";

import { useEffect, useState } from "react";
import { linkGoogleCalendar } from "@/lib/googleCalendar";
import { sbBrowser } from "@/lib/supabase-browser";
import type { Tarefa } from "@/lib/types";
import { lerOpcoes, vaiSozinha, type Opcoes } from "@/supabase/functions/_shared/visitas";

// "Adicionar ao Google Calendar" na janela de uma tarefa ou marcação.
// Com a conta ligada: o que está escolhido em Conta já vai sozinho; o resto vai quando se carrega aqui e ficam acertadas com o Cockpit.
// Sem a conta ligada: abre o Google Calendar com a marcação preenchida (só falta guardar).
export default function BotaoGoogle({ t }: { t: Tarefa }) {
  // null: ainda não se sabe; false: sem conta ligada.
  const [opcoes, setOpcoes] = useState<Opcoes | false | null>(null);
  const [incluir, setIncluir] = useState(!!t.google_incluir);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    sbBrowser()
      .rpc("google_opcoes")
      .then(({ data }) => setOpcoes(data ? lerOpcoes(data) : false));
  }, []);

  async function alternar() {
    setErro(false);
    const { error } = await sbBrowser().from("tarefas").update({ google_incluir: !incluir }).eq("id", t.id);
    if (error) return setErro(true);
    t.google_incluir = !incluir; // a mesma tarefa pode voltar a ser aberta antes de a lista recarregar
    setIncluir(!incluir);
  }

  if (opcoes === null) return null;
  const botao = "block w-full rounded-xl border border-linha py-2.5 text-center text-sm font-semibold text-tinta";
  if (!opcoes)
    return (
      <a href={linkGoogleCalendar(t)} target="_blank" rel="noopener" className={botao}>
        Adicionar ao Google Calendar
      </a>
    );
  if (vaiSozinha({ ...t, nao_feita_em: t.nao_feita_em ?? null, criado_por: null }, opcoes))
    return <p className="text-center text-sm text-secundario">Vai sozinha para o teu Google Calendar.</p>;
  return (
    <>
      <button onClick={alternar} className={botao}>
        {incluir ? "Tirar do Google Calendar" : "Adicionar ao Google Calendar"}
      </button>
      {incluir && <p className="text-center text-sm text-secundario">No teu Google Calendar dentro de um minuto.</p>}
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">Não foi possível guardar. Tenta outra vez.</p>}
    </>
  );
}
