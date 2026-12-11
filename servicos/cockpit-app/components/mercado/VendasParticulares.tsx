"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/Toast";
import { atualizarPorProprietario } from "@/lib/oportunidades";
import { adicionarParticular, baixou, carregarParticulares, desfazerIgnorar, ignorarParticular, nomePortal, type Particular } from "@/lib/particulares";
import { sbBrowser } from "@/lib/supabase-browser";

// Topo dos Proprietários: vendas particulares nas zonas do agente (anúncios dos portais marcados como particular).
// "Adicionar" cria o proprietário em "lead" já preenchido; "Ignorar" esconde o anúncio só para esta empresa.
const MOSTRAR = 3;
const euros = (v: number | null) => (v == null ? "Preço por saber" : `${Math.round(v).toLocaleString("pt-PT")} €`);

export default function VendasParticulares({ aoAdicionar }: { aoAdicionar: () => void }) {
  const [lista, setLista] = useState<Particular[] | null>(null);
  const [aberto, setAberto] = useState(false);
  const [todos, setTodos] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const { avisar } = useToast();

  useEffect(() => {
    carregarParticulares(sbBrowser())
      .then(setLista)
      .catch(() => setLista(null)); // sem a tabela ou sem rede: o bloco não aparece, a lista de proprietários continua
  }, []);

  if (!lista || !lista.length) return null;
  const tirar = (id: string) => setLista((l) => (l ?? []).filter((x) => x.id !== id));

  async function adicionar(i: Particular) {
    setOcupado(i.id);
    try {
      const id = await adicionarParticular(sbBrowser(), i);
      tirar(i.id);
      atualizarPorProprietario(id).catch(() => {});
      aoAdicionar();
      avisar("Adicionado aos proprietários. Corrige o nome depois do primeiro contacto.");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível adicionar.");
    } finally {
      setOcupado(null);
    }
  }

  async function ignorar(i: Particular) {
    setOcupado(i.id);
    try {
      await ignorarParticular(sbBrowser(), i.id);
      tirar(i.id);
      avisar("Anúncio ignorado.", {
        rotulo: "Desfazer",
        onAcao: () => desfazerIgnorar(sbBrowser(), i.id).then(() => setLista((l) => [i, ...(l ?? [])])),
      });
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível ignorar.");
    } finally {
      setOcupado(null);
    }
  }

  const visiveis = todos ? lista : lista.slice(0, MOSTRAR);
  return (
    <section aria-labelledby="particulares-titulo" className="rounded-2xl bg-azul-suave">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span>
          <span id="particulares-titulo" className="block text-sm font-semibold text-azul-escuro">
            {lista.length === 1 ? "1 venda particular" : `${lista.length} vendas particulares`} na tua zona
          </span>
          <span className="block text-xs text-azul-escuro/80">Proprietários sem agência. Bons para angariar.</span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-azul-escuro transition-transform ${aberto ? "rotate-180" : ""}`}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {aberto && (
        <div className="space-y-2 px-2 pb-2">
          <ul className="space-y-2">
            {visiveis.map((i) => (
              <li key={i.id} className="flex gap-3 rounded-xl bg-white p-2.5">
                {i.foto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.foto} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-lg bg-black/5 object-cover" />
                ) : (
                  <div aria-hidden className="h-20 w-20 shrink-0 rounded-lg bg-black/5" />
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>
                    <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-tinta">
                      {euros(i.preco)}
                      {baixou(i) && <span className="rounded-full bg-ambar-fundo px-2 py-0.5 text-xs font-semibold text-ambar-texto">Baixou</span>}
                    </p>
                    <p className="truncate text-sm text-tinta">{i.titulo ?? [i.tipologia, i.tipo_imovel].filter(Boolean).join(" ")}</p>
                    <p className="truncate text-xs text-secundario">
                      {[i.freguesia, i.concelho].filter(Boolean).join(", ")} · {nomePortal(i.portal)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={ocupado === i.id}
                      onClick={() => adicionar(i)}
                      className="min-h-[36px] rounded-full bg-tinta px-3.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Adicionar
                    </button>
                    <a href={i.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[36px] items-center rounded-full bg-black/5 px-3.5 text-sm font-semibold text-tinta">
                      Ver anúncio
                    </a>
                    <button
                      type="button"
                      disabled={ocupado === i.id}
                      onClick={() => ignorar(i)}
                      className="min-h-[36px] rounded-full px-3 text-sm font-medium text-secundario disabled:opacity-50"
                    >
                      Ignorar
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {lista.length > MOSTRAR && (
            <button type="button" onClick={() => setTodos((t) => !t)} className="min-h-[40px] w-full rounded-xl text-sm font-semibold text-azul-escuro">
              {todos ? "Mostrar menos" : `Ver todas (${lista.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
