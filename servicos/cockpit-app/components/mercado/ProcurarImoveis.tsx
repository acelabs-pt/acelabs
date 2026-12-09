"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import SwipeLinha from "@/components/gestos/SwipeLinha";
import { Foto, NOMES_PORTAL, eur } from "@/components/mercado/ImoveisMercado";
import { useEnvioPendente } from "@/components/mercado/envio";
import PainelRemovido from "@/components/mercado/PainelRemovido";
import { useToast } from "@/components/Toast";
import { sbBrowser } from "@/lib/supabase-browser";
import { linkWhatsapp } from "@/lib/whatsapp";
import { escolherDez, mensagemVarios, visivel, type SugestaoMercado } from "@/lib/mercado";
import { desvios, POUCOS } from "@/lib/mercado-quase";
import { ESTADOS_A_PROCURAR, type PerfilComprador, type Zona } from "@/lib/oportunidades";

// Procurar imóveis: 10 anúncios de cada vez para os compradores que ainda procuram. Deslizar para a direita envia por
// WhatsApp, para a esquerda tira da lista (e pergunta porquê); quando um sai, entra o seguinte. Em "Escolher vários"
// juntam-se imóveis do mesmo comprador numa só mensagem. Tocar num cartão mostra o resto e os botões.
type Comprador = { id: string; nome: string; telemovel: string | null };
type Item = SugestaoMercado & { fora: string[] };
type Cartao = Item & { repetidos: Item[] };
type LinhaComprador = PerfilComprador & { id: string; contactos: { nome: string; telemovel: string | null } | null; comprador_zonas: Zona[] };

const DICA = "cockpit-dica-procurar";
const idsDe = (c: Cartao) => [c.id, ...c.repetidos.map((x) => x.id)]; // os repetidos do mesmo imóvel mudam juntos

export default function ProcurarImoveis() {
  const { avisar } = useToast();
  const [compradores, setCompradores] = useState<Map<string, Comprador> | null>(null);
  const [sugestoes, setSugestoes] = useState<Item[]>([]);
  const [so, setSo] = useState<string | null>(null); // filtro por comprador
  const [aProcurar, setAProcurar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [varios, setVarios] = useState(false);
  const [escolhidos, setEscolhidos] = useState<Cartao[]>([]);
  const [verBaixas, setVerBaixas] = useState(false);
  const [removido, setRemovido] = useState<{ ids: string[]; chave: number } | null>(null);
  const [dica, setDica] = useState(false);

  const carregar = useCallback(async () => {
    const sb = sbBrowser();
    const { data: cs, error } = await sb
      .from("compradores")
      .select("id, tipo_imovel, tipologia_minima, expectativa_valor, orcamentos, contactos(nome, telemovel), comprador_zonas(distrito, concelho, freguesia)")
      .in("estado", ESTADOS_A_PROCURAR);
    if (error) {
      setErro("Não foi possível carregar. Confirma a ligação e tenta outra vez.");
      return null;
    }
    const linhas = (cs ?? []) as unknown as LinhaComprador[];
    const perfis = new Map(linhas.map((c) => [c.id, c]));
    const mapa = new Map<string, Comprador>(linhas.map((c) => [c.id, { id: c.id, nome: c.contactos?.nome ?? "Comprador", telemovel: c.contactos?.telemovel ?? null }]));
    // por comprador, para um com centenas de anúncios não deixar os outros de fora
    const listas = await Promise.all(
      [...mapa.keys()].map((id) =>
        sb
          .from("sugestoes_mercado")
          .select("id, comprador_id, nota, porque, confirmar, estado, motivo, imoveis_mercado(*)")
          .eq("comprador_id", id)
          .eq("estado", "nova")
          .order("nota", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .limit(60),
      ),
    );
    // fora os que já não servem os critérios de agora; os quase certos ficam identificados
    const todas = listas
      .flatMap((l) => (l.data ?? []) as unknown as SugestaoMercado[])
      .filter((s) => s.imoveis_mercado && s.imoveis_mercado.ativo !== false)
      .flatMap((s): Item[] => {
        const perfil = perfis.get(s.comprador_id)!;
        const falha = desvios(perfil, perfil.comprador_zonas ?? [], s.imoveis_mercado);
        return falha === null ? [] : [{ ...s, fora: falha }];
      });
    setErro(null);
    setSugestoes(todas);
    setCompradores(mapa);
    return { mapa, todas };
  }, []);

  const envio = useEnvioPendente((p) => {
    avisar(`Ficou na ficha de ${p.nome.split(" ")[0]}.`);
    carregar();
  });

  // Ao entrar: filtro vindo da ficha (?c=), dica do gesto nas primeiras vezes, e procura (com nota da IA) para os
  // compradores com poucos anúncios avaliados.
  const feito = useRef(false);
  useEffect(() => {
    if (feito.current) return;
    feito.current = true;
    const q = new URLSearchParams(window.location.search);
    if (q.get("c")) setSo(q.get("c"));
    if (q.get("varios")) setVarios(true);
    const vezes = Number(localStorage.getItem(DICA) ?? 0);
    if (vezes < 3) {
      setDica(true);
      localStorage.setItem(DICA, String(vezes + 1));
    }
    (async () => {
      const r = await carregar();
      if (!r) return;
      const semNada = [...r.mapa.keys()].filter((id) => r.todas.filter((s) => s.comprador_id === id && s.nota != null).length < POUCOS).slice(0, 8);
      if (!semNada.length) return;
      setAProcurar(true);
      for (const compradorId of semNada) {
        const resposta = await fetch("/api/mercado/sugerir", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ compradorId }) }).catch(() => null);
        if (resposta?.ok) await carregar();
      }
      setAProcurar(false);
    })();
  }, [carregar]);

  async function mudarEstado(ids: string[], estado: "nova" | "descartada") {
    setSugestoes((v) => v.map((s) => (ids.includes(s.id) ? { ...s, estado } : s)));
    const { error } = await sbBrowser().from("sugestoes_mercado").update({ estado, motivo_descarte: null }).in("id", ids);
    if (error) {
      avisar("Não ficou guardado. Tenta outra vez.");
      await carregar();
    }
  }

  function remover(cartao: Cartao) {
    const ids = idsDe(cartao);
    mudarEstado(ids, "descartada");
    setRemovido({ ids, chave: Date.now() });
  }

  function enviar(cartoes: Cartao[]) {
    const c = compradores?.get(cartoes[0].comprador_id);
    if (!c) return;
    if (!c.telemovel) return avisar(`${c.nome} não tem telemóvel na ficha.`);
    const imoveis = cartoes.map((x) => x.imoveis_mercado);
    window.open(linkWhatsapp(c.telemovel, mensagemVarios(c.nome, imoveis)), "_blank", "noopener");
    envio.pedir({ compradorId: c.id, nome: c.nome, ids: cartoes.flatMap(idsDe), imoveis: imoveis.map(({ link, titulo, preco }) => ({ link, titulo, preco })) });
    setEscolhidos([]);
    setVarios(false);
  }

  function escolher(cartao: Cartao) {
    if (escolhidos.some((x) => x.id === cartao.id)) return setEscolhidos((v) => v.filter((x) => x.id !== cartao.id));
    if (escolhidos.length && escolhidos[0].comprador_id !== cartao.comprador_id) {
      return avisar("Escolhe imóveis do mesmo comprador. Usa o filtro por comprador.");
    }
    setEscolhidos((v) => [...v, cartao]);
  }

  const porVer = sugestoes.filter((s) => s.estado === "nova");
  const nomes = [...new Set(porVer.map((s) => s.comprador_id))].map((id) => compradores?.get(id)).filter((c): c is Comprador => !!c);
  const escolhido = nomes.some((c) => c.id === so) ? so : null;
  const doFiltro = porVer.filter((s) => !escolhido || s.comprador_id === escolhido);
  const baixas = doFiltro.filter((s) => !visivel(s)).length;
  const filtradas = verBaixas ? doFiltro : doFiltro.filter(visivel);
  // os certos primeiro; os quase só preenchem o que faltar até 10
  const certas = escolherDez(filtradas.filter((s) => !s.fora.length));
  const dez = [...certas, ...escolherDez(filtradas.filter((s) => s.fora.length), 10 - certas.length)] as Cartao[];
  const paraQuem = escolhidos.length ? compradores?.get(escolhidos[0].comprador_id) : null;

  return (
    <div className={`mx-auto max-w-xl space-y-4 ${varios ? "pb-40" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-3xl font-bold tracking-tight text-tinta">
            Procurar imóveis
            <span className="rounded-full bg-ambar-fundo px-2 py-0.5 text-[11px] font-semibold tracking-normal text-ambar-texto">Em testes</span>
          </h1>
          {dica && !varios && <p className="text-sm text-secundario">Desliza para a direita para enviar, para a esquerda para remover. Toca para ver mais.</p>}
          {varios && <p className="text-sm text-secundario">Toca nos imóveis a enviar ao mesmo comprador.</p>}
        </div>
        {!!dez.length && (
          <button
            onClick={() => {
              setVarios((v) => !v);
              setEscolhidos([]);
              setAberto(null);
            }}
            aria-pressed={varios}
            className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-sm font-semibold ${varios ? "bg-tinta text-white" : "bg-azul-suave text-azul-escuro"}`}
          >
            {varios ? "Cancelar" : "Escolher vários"}
          </button>
        )}
      </div>

      {erro && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
      {aProcurar && (
        <p role="status" className="text-sm text-secundario">
          A procurar mais anúncios…
        </p>
      )}

      {nomes.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Filtrar por comprador">
          {[{ id: null as string | null, nome: "Todos" }, ...nomes].map((c) => (
            <button
              key={c.id ?? "todos"}
              onClick={() => setSo(c.id)}
              aria-pressed={escolhido === c.id}
              className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-sm font-semibold ${escolhido === c.id ? "bg-tinta text-white" : "bg-black/5 text-tinta"}`}
            >
              {c.id ? c.nome.split(" ").slice(0, 2).join(" ") : c.nome}
            </button>
          ))}
        </div>
      )}

      {!compradores ? (
        !erro && <p className="text-sm text-secundario">A carregar...</p>
      ) : !dez.length ? (
        !aProcurar && (
          <div className="rounded-3xl border border-linha bg-white p-5 text-sm text-secundario">
            {baixas
              ? `Só há anúncios com nota baixa (${baixas}).`
              : compradores.size
                ? "Não há anúncios por ver. Quando chegar um que sirva aos teus compradores, aparece aqui."
                : "Ainda não tens compradores a procurar. Cria um com a zona e o orçamento."}
            {baixas ? (
              <button onClick={() => setVerBaixas(true)} className="mt-3 block font-semibold text-azul-escuro">
                Ver mesmo assim
              </button>
            ) : (
              <Link href="/crm/compradores" className="mt-3 block font-semibold text-azul-escuro">
                Ver compradores
              </Link>
            )}
          </div>
        )
      ) : (
        <ul className="space-y-2">
          {dez.map((s) => {
            const i = s.imoveis_mercado;
            const c = compradores.get(s.comprador_id)!;
            const zona = i.freguesia ? i.freguesia.replace(/^União das freguesias de /, "") : i.concelho;
            const meta = [i.tipologia, i.area_m2 ? `${Math.round(i.area_m2)} m²` : null, zona, NOMES_PORTAL[i.portal] ?? i.portal].filter(Boolean).join(" · ");
            const descida = i.preco_anterior && i.preco ? i.preco_anterior - i.preco : 0;
            const abrir = aberto === s.id;
            const marcado = escolhidos.some((x) => x.id === s.id);
            // em "Escolher vários" o toque é do cartão inteiro: um botão desativado engoliria o clique
            const Cabeca = varios ? "div" : "button";
            const cartao = (
              <article
                {...(varios
                  ? {
                      role: "checkbox",
                      "aria-checked": marcado,
                      tabIndex: 0,
                      onClick: () => escolher(s),
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          escolher(s);
                        }
                      },
                    }
                  : {})}
                className={`cursor-pointer rounded-2xl border bg-white p-2.5 ${marcado ? "border-azul ring-2 ring-azul/30" : "border-linha"}`}
              >
                <Cabeca
                  {...(varios
                    ? {}
                    : { type: "button" as const, onClick: () => setAberto(abrir ? null : s.id), "aria-expanded": abrir })}
                  className="flex w-full gap-3 text-left"
                >
                  <span className="relative block h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-black/5">
                    <Foto src={i.foto} alt="" />
                    {varios && (
                      <span className={`absolute left-1 top-1 grid h-6 w-6 place-items-center rounded-full border-2 border-white text-xs font-bold ${marcado ? "bg-azul text-white" : "bg-black/30"}`} aria-hidden>
                        {marcado && (
                          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 8.5l3.2 3L13 4.5" />
                          </svg>
                        )}
                      </span>
                    )}
                  </span>
                  <span className="block min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-base font-bold leading-tight text-tinta">{i.preco ? eur(i.preco) : "Preço por saber"}</span>
                      {s.nota != null && <span className="shrink-0 rounded-full bg-azul-suave px-2 py-0.5 text-xs font-bold text-azul-escuro">{s.nota}/10</span>}
                    </span>
                    <span className={`block text-sm font-medium leading-snug text-tinta ${abrir ? "" : "truncate"}`}>{i.titulo}</span>
                    <span className="block truncate text-xs text-secundario">{meta}</span>
                    {!escolhido && <span className="block truncate text-xs font-semibold text-azul-escuro">Para {c.nome}</span>}
                  </span>
                </Cabeca>
                {(s.fora.length > 0 || descida > 0) && (
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {descida > 0 && <span className="rounded-full bg-ambar-fundo px-2.5 py-0.5 text-xs font-semibold text-ambar-texto">Baixou {eur(descida)}</span>}
                    {s.fora.length > 0 && <span className="rounded-full bg-ambar-fundo px-2.5 py-0.5 text-xs font-semibold text-ambar-texto">{s.fora.join(", ")}</span>}
                  </p>
                )}
                {s.porque && <p className={`mt-1.5 text-sm leading-snug text-tinta ${abrir ? "" : "line-clamp-1"}`}>{s.porque}</p>}
                {abrir && !varios && (
                  <div onClick={(e) => e.stopPropagation()}>
                    {s.confirmar && <p className="mt-1 text-xs leading-snug text-ambar-texto">A confirmar: {s.confirmar}</p>}
                    <div className="mt-3 flex gap-2">
                      <a href={i.link} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-linha text-sm font-semibold text-tinta">
                        Ver anúncio
                      </a>
                      <button onClick={() => enviar([s])} className="min-h-[44px] flex-1 rounded-full bg-tinta text-sm font-semibold text-white">
                        Enviar
                      </button>
                      <button onClick={() => remover(s)} className="min-h-[44px] flex-1 rounded-full bg-black/5 text-sm font-semibold text-tinta">
                        Remover
                      </button>
                    </div>
                    <Link href={`/crm/compradores/${c.id}`} className="mt-2 block text-center text-xs font-semibold text-azul-escuro">
                      Abrir a ficha de {c.nome.split(" ")[0]}
                    </Link>
                  </div>
                )}
              </article>
            );
            return (
              <li key={s.id}>
                {varios ? (
                  cartao
                ) : (
                  <SwipeLinha
                    direita={{ rotulo: "Enviar", classe: "bg-verde-suave text-tinta", onAcao: () => enviar([s]) }}
                    esquerda={{ rotulo: "Remover", classe: "bg-red-50 text-red-700", onAcao: () => remover(s) }}
                  >
                    {cartao}
                  </SwipeLinha>
                )}
              </li>
            );
          })}
          {baixas > 0 && !verBaixas && (
            <li>
              <button onClick={() => setVerBaixas(true)} className="min-h-[44px] w-full rounded-2xl bg-black/5 text-sm font-semibold text-secundario">
                Ver mais {baixas} com nota baixa
              </button>
            </li>
          )}
        </ul>
      )}

      {varios && (
        <div className="print:hidden fixed inset-x-0 bottom-[calc(9.25rem+var(--fundo))] z-30 flex justify-center px-4 md:bottom-6 md:left-56">
          <button
            onClick={() => enviar(escolhidos)}
            disabled={!escolhidos.length}
            className="min-h-[52px] w-full max-w-md rounded-full bg-tinta text-base font-semibold text-white shadow-lg shadow-black/20 disabled:opacity-50"
          >
            {escolhidos.length ? `Enviar ${escolhidos.length === 1 ? "1 imóvel" : `${escolhidos.length} imóveis`} a ${paraQuem?.nome.split(" ")[0] ?? ""}` : "Escolhe os imóveis"}
          </button>
        </div>
      )}

      {envio.elemento}
      {removido && !envio.elemento && (
        <PainelRemovido
          key={removido.chave}
          ids={removido.ids}
          onFechar={() => setRemovido(null)}
          onDesfazer={() => {
            mudarEstado(removido.ids, "nova");
            setRemovido(null);
          }}
        />
      )}
    </div>
  );
}
