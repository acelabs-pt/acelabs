"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";
import AgendarTarefa from "@/components/crm/AgendarTarefa";
import { BotoesPasso, EditarPasso, eliminarPasso } from "@/components/crm/AcoesPasso";
import { moverTarefaPara, reporTarefa } from "@/lib/tarefas";
import DetalheItem from "@/components/calendario/DetalheItem";
import type { Tarefa } from "@/lib/types";
import { formatarDia, formatarHora } from "@/lib/datas";
import type { ImovelComprador } from "@/lib/comprador";

/** Nome curto de um imóvel enviado: a descrição, ou o endereço do anúncio sem o "https://www.". */
export function nomeImovel(i: Pick<ImovelComprador, "descricao" | "link">): string {
  if (i.descricao) return i.descricao;
  if (!i.link) return "Imóvel";
  try {
    const u = new URL(i.link);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`.slice(0, 48);
  } catch {
    return i.link.slice(0, 48);
  }
}

// Próximos passos do comprador: "enviar novas opções de imóveis" (uma só linha, por muitas semanas que estejam por fazer) e "agendar escritura".
// A tarefa não se marca à mão: fecha quando se regista um imóvel como "Enviado" (as etiquetas de atraso estão no topo da ficha).
export default function AgendaDoComprador({
  compradorId,
  contactoId,
  nome,
  versao = 0,
}: {
  compradorId: string;
  contactoId: string;
  nome: string;
  versao?: number;
}) {
  type Linha = Tarefa;
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [recarregar, setRecarregar] = useState(0);
  const [naoFeitas, setNaoFeitas] = useState<{ id: string; titulo: string; inicio: string | null; nao_feita_em: string }[]>([]);
  const [verNaoFeitas, setVerNaoFeitas] = useState(false);
  const [verTodosPassos, setVerTodosPassos] = useState(false);
  const [editarPasso, setEditarPasso] = useState<string | null>(null);
  // Tarefa agendada aberta na janela (mudar dia e hora, apagar).
  const [aberta, setAberta] = useState<Tarefa | null>(null);
  const primeiro = nome.split(" ")[0];

  useEffect(() => {
    sbBrowser()
      .from("tarefas")
      .select("*")
      .eq("comprador_id", compradorId)
      .eq("feita", false)
      .or("titulo.like.Enviar%,chave_automacao.like.%:agendar-escritura,chave_automacao.like.manual:comprador:%")
      .order("inicio", { ascending: true })
      .limit(100)
      .then(({ data }) => setLinhas((data ?? []) as Linha[]));
  }, [compradorId, versao, recarregar]);

  // Tarefas dadas como "não feitas" (já não faziam sentido): ficam registadas na ficha, com opção de repor.
  useEffect(() => {
    sbBrowser()
      .from("tarefas")
      .select("id, titulo, inicio, nao_feita_em")
      .eq("comprador_id", compradorId)
      .not("nao_feita_em", "is", null)
      .order("nao_feita_em", { ascending: false })
      .limit(30)
      .then(({ data }) => setNaoFeitas((data ?? []) as { id: string; titulo: string; inicio: string | null; nao_feita_em: string }[]));
  }, [compradorId, versao, recarregar]);

  async function repor(id: string) {
    await reporTarefa({ id });
    setRecarregar((v) => v + 1);
  }

  async function feita(t: Linha) {
    setLinhas((l) => (l ?? []).filter((x) => x.id !== t.id));
    await sbBrowser().from("tarefas").update({ feita: true, feita_em: new Date().toISOString() }).eq("id", t.id);
  }

  const enviar = (linhas ?? []).some((t) => t.titulo.startsWith("Enviar"));
  const escritura = (linhas ?? []).some((t) => t.chave_automacao?.endsWith(":agendar-escritura"));
  const agendadas = (linhas ?? []).filter((t) => t.chave_automacao?.startsWith("manual:comprador:"));

  const Passo = ({ titulo, nota }: { titulo: string; nota: string }) => (
    <div className="flex items-start gap-2.5">
      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-ambar" aria-hidden="true" />
      <div>
        <p className="text-sm font-medium text-tinta">{titulo}</p>
        <p className="text-xs text-secundario">{nota}</p>
      </div>
    </div>
  );

  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-white p-5" aria-labelledby="proximos-comprador">
      <div className="flex items-center justify-between">
        <h3 id="proximos-comprador" className="text-sm font-semibold text-tinta">
          Próximos passos
        </h3>
        <Link href="/calendario" className="text-sm font-medium text-azul-escuro">
          Calendário
        </Link>
      </div>

      {linhas === null ? (
        <p className="text-sm text-secundario">A carregar...</p>
      ) : !enviar && !escritura && agendadas.length === 0 ? (
        <p className="text-sm text-secundario">Nada por fazer com {primeiro}.</p>
      ) : (
        (() => {
          // só os 3 primeiros passos; o resto fica atrás de "Ver mais"
          const passos = [
            ...(escritura ? [<Passo key="escritura" titulo={`Agendar escritura com ${primeiro}`} nota="Fecha sozinho quando marcas a escritura como agendada." />] : []),
            ...(enviar ? [<Passo key="enviar" titulo={`Enviar novas opções de imóveis a ${primeiro}`} nota="Fecha sozinho quando registas um imóvel como enviado." />] : []),
            ...agendadas.map((t) => (
            <div key={t.id}>
            <div className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" onChange={() => feita(t)} aria-label="Marcar como feita" className="mt-1" />
              <button type="button" onClick={() => setAberta(t)} className="min-w-0 text-left text-tinta">
                {t.titulo}
                {t.inicio && (
                  <span className={`block text-xs ${new Date(t.inicio) < new Date() ? "text-ambar-texto" : "text-secundario"}`}>
                    {formatarDia(new Date(t.inicio))} {formatarHora(t.inicio)}
                  </span>
                )}
              </button>
              <BotoesPasso titulo={t.titulo} onEditar={() => setEditarPasso(t.id)} onEliminar={async () => { if (await eliminarPasso(t)) setRecarregar((v) => v + 1); }} />
            </div>
            {editarPasso === t.id && (
              <EditarPasso t={t} onFechar={() => setEditarPasso(null)} aoMudar={() => setRecarregar((v) => v + 1)} />
            )}
            </div>
            )),
          ];
          return (
            <div className="space-y-3">
              {verTodosPassos ? passos : passos.slice(0, 3)}
              {passos.length > 3 && (
                <button type="button" onClick={() => setVerTodosPassos((v) => !v)} aria-expanded={verTodosPassos} className="text-sm font-medium text-azul-escuro">
                  {verTodosPassos ? "Ver menos" : `Ver mais (${passos.length - 3})`}
                </button>
              )}
            </div>
          );
        })()
      )}

      {aberta && (
        <DetalheItem
          t={aberta}
          semLigacao
          onFechar={() => setAberta(null)}
          onAlternar={async () => {
            const t = aberta;
            setAberta(null);
            await feita(t);
          }}
          onApagar={async () => {
            if (!window.confirm(`Apagar "${aberta.titulo}"?`)) return;
            const id = aberta.id;
            setAberta(null);
            await sbBrowser().from("tarefas").delete().eq("id", id);
            setRecarregar((v) => v + 1);
          }}
          onMudar={async (quando) => {
            const t = aberta;
            setAberta(null);
            await moverTarefaPara(t, quando);
            setRecarregar((v) => v + 1);
          }}
        />
      )}

      <AgendarTarefa origem="comprador" clienteId={compradorId} contactoId={contactoId} aoCriar={() => setRecarregar((v) => v + 1)} />

      {naoFeitas.length > 0 && (
        <div className="border-t border-linha pt-3">
          <button type="button" onClick={() => setVerNaoFeitas((v) => !v)} aria-expanded={verNaoFeitas} className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-secundario">
            <span>Não feitas ({naoFeitas.length})</span>
            <svg viewBox="0 0 24 24" className={`h-4 w-4 transition-transform ${verNaoFeitas ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          {verNaoFeitas && (
            <ul className="mt-2 divide-y divide-linha">
              {naoFeitas.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 text-secundario line-through">
                    {t.titulo}
                    <span className="block text-xs no-underline">dada como não feita em {formatarDia(new Date(t.nao_feita_em))}</span>
                  </span>
                  <button type="button" onClick={() => repor(t.id)} className="shrink-0 text-xs font-medium text-azul underline">
                    Repor
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
