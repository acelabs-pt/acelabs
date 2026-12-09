"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";
import { linkWhatsapp } from "@/lib/whatsapp";
import { juntarRepetidos, mensagemImovel, visivel, type SugestaoMercado } from "@/lib/mercado";
import { useEnvioPendente } from "@/components/mercado/envio";
import PainelRemovido from "@/components/mercado/PainelRemovido";
import { desvios } from "@/lib/mercado-quase";
import type { PerfilComprador, Zona } from "@/lib/oportunidades";

// Imóveis do mercado para um comprador: ao abrir a ficha (e logo a seguir a criar o comprador) procura na base
// partilhada os anúncios que servem e mostra-os numa fila de cartões com foto, nota da IA e o link do anúncio.
export const NOMES_PORTAL: Record<string, string> = { idealista: "idealista", imovirtual: "Imovirtual", supercasa: "SUPERCASA", casasapo: "Casa Sapo", casafari: "CASAFARI", olx: "OLX", custojusto: "CustoJusto" };
export const eur = (n: number) => `${Math.round(n).toLocaleString("pt-PT")} €`;

export function Foto({ src, alt }: { src: string | null; alt: string }) {
  const [falhou, setFalhou] = useState(false);
  if (!src || falhou)
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-azul-suave text-azul-escuro" aria-hidden>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
        </svg>
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element -- miniatura externa do portal, sem otimização do Next
  return <img src={src} alt={alt} loading="lazy" onError={() => setFalhou(true)} className="absolute inset-0 h-full w-full object-cover" />;
}

function corNota(n: number) {
  return n >= 8 ? "bg-verde-suave text-tinta" : n >= 5 ? "bg-ambar-fundo text-ambar-texto" : "bg-black/60 text-white";
}

type Item = SugestaoMercado & { fora?: string[] };

export default function ImoveisMercado({ compradorId, nome, telemovel, versao = 0, aoEnviar }: { compradorId: string; nome: string; telemovel: string | null; versao?: number; aoEnviar?: () => void }) {
  const [itens, setItens] = useState<Item[] | null>(null);
  const [aProcurar, setAProcurar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [verBaixas, setVerBaixas] = useState(false);
  const [removido, setRemovido] = useState<{ ids: string[]; chave: number } | null>(null);

  const carregar = useCallback(async () => {
    const sb = sbBrowser();
    const [{ data }, { data: perfil }, { data: zonas }] = await Promise.all([
      sb.from("sugestoes_mercado").select("id, comprador_id, nota, porque, confirmar, estado, motivo, imoveis_mercado(*)").eq("comprador_id", compradorId).neq("estado", "descartada"),
      sb.from("compradores").select("tipo_imovel, tipologia_minima, expectativa_valor, orcamentos").eq("id", compradorId).maybeSingle(),
      sb.from("comprador_zonas").select("distrito, concelho, freguesia").eq("comprador_id", compradorId),
    ]);
    // anúncios que já não aparecem há meses (ativo = false) saem da lista
    // saem também os que deixaram de servir quando se mudaram os critérios (os já enviados ficam)
    const lista = ((data ?? []) as unknown as SugestaoMercado[])
      .filter((s) => s.imoveis_mercado && s.imoveis_mercado.ativo !== false)
      .flatMap((s): Item[] => {
        const falha = perfil ? desvios(perfil as unknown as PerfilComprador, (zonas ?? []) as Zona[], s.imoveis_mercado) : [];
        return falha === null && s.estado !== "enviada" ? [] : [{ ...s, fora: falha ?? [] }];
      });
    // os certos primeiro, depois os quase; dentro de cada grupo, pela nota
    lista.sort((a, b) => a.fora!.length - b.fora!.length || (b.nota ?? -1) - (a.nota ?? -1) || b.imoveis_mercado.primeiro_visto.localeCompare(a.imoveis_mercado.primeiro_visto));
    setItens(lista);
  }, [compradorId]);

  const emCurso = useRef(false);
  const procurar = useCallback(async () => {
    if (emCurso.current) return; // uma procura de cada vez
    emCurso.current = true;
    setAProcurar(true);
    setAviso(null);
    try {
      const r = await fetch("/api/mercado/sugerir", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ compradorId }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setAviso(j.erro ?? "Não foi possível procurar agora.");
      else if (j.aviso) setAviso(j.aviso);
      await carregar();
    } finally {
      emCurso.current = false;
      setAProcurar(false);
    }
  }, [compradorId, carregar]);

  useEffect(() => {
    carregar().then(procurar);
  }, [carregar, procurar, versao]);

  const envio = useEnvioPendente(() => {
    carregar();
    aoEnviar?.();
  });

  async function remover(s: SugestaoMercado & { repetidos: SugestaoMercado[] }) {
    const ids = [s.id, ...s.repetidos.map((x) => x.id)]; // os repetidos do mesmo imóvel mudam juntos
    setItens((v) => (v ?? []).filter((x) => !ids.includes(x.id)));
    setRemovido({ ids, chave: Date.now() });
    await sbBrowser().from("sugestoes_mercado").update({ estado: "descartada", motivo_descarte: null }).in("id", ids);
  }

  async function desfazer(ids: string[]) {
    setRemovido(null);
    await sbBrowser().from("sugestoes_mercado").update({ estado: "nova" }).in("id", ids);
    await carregar();
  }

  const primeiro = nome.split(" ")[0];
  const todosCartoes = juntarRepetidos(itens ?? []);
  const baixas = todosCartoes.filter((s) => !visivel(s)).length;
  const cartoes = verBaixas ? todosCartoes : todosCartoes.filter(visivel);
  const enviados = cartoes.filter((s) => s.estado === "enviada").length;
  const porVer = cartoes.filter((s) => s.estado === "nova");
  const quase = porVer.filter((s) => s.fora?.length).length;
  const certos = porVer.length - quase;
  const resumo = [certos === 1 ? "1 certo" : certos ? `${certos} certos` : "Nenhum certo", quase ? `${quase} quase` : null, enviados ? (enviados === 1 ? "1 enviado" : `${enviados} enviados`) : null].filter(Boolean).join(" · ");

  return (
    <section className="space-y-3 rounded-3xl border border-linha bg-white py-5">
      <div className="flex items-start justify-between gap-3 px-5">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-tinta">
            Imóveis do mercado
            <span
              title="Funcionalidade nova, em testes: confirma sempre no anúncio antes de enviar ao comprador."
              className="rounded-full bg-ambar-fundo px-2 py-0.5 text-[11px] font-semibold text-ambar-texto"
            >
              Em testes
            </span>
          </h3>
          <p className="text-xs text-secundario">
            {aProcurar ? `A procurar para ${primeiro}…` : cartoes.length ? resumo : "Do idealista e outros portais"}
          </p>
          {porVer.length > 1 && (
            <Link href={`/imoveis?c=${compradorId}&varios=1`} className="text-xs font-semibold text-azul-escuro">
              Enviar vários de uma vez
            </Link>
          )}
        </div>
        <button
          onClick={procurar}
          disabled={aProcurar}
          className="min-h-[36px] shrink-0 rounded-full bg-azul-suave px-3.5 text-xs font-semibold text-azul-escuro disabled:opacity-50"
        >
          {aProcurar ? "A procurar…" : "Procurar"}
        </button>
      </div>

      {aviso && <p className="mx-5 rounded-xl bg-ambar-fundo px-3 py-2 text-xs text-ambar-texto">{aviso}</p>}

      {itens === null || (aProcurar && !itens.length) ? (
        <div className="flex gap-3 overflow-hidden px-5" aria-label="A procurar imóveis">
          {[0, 1].map((k) => (
            <div key={k} className="w-[78%] max-w-[300px] shrink-0 animate-pulse space-y-2">
              <div className="aspect-[16/9] rounded-2xl bg-black/5" />
              <div className="h-4 w-1/2 rounded bg-black/5" />
              <div className="h-3 w-4/5 rounded bg-black/5" />
            </div>
          ))}
        </div>
      ) : !cartoes.length ? (
        <p className="px-5 text-sm text-secundario">
          {baixas ? `Só há anúncios com nota baixa (${baixas}). ` : "Ainda não há anúncios que encaixem. A base é atualizada várias vezes por dia e esta lista enche sozinha."}
          {baixas > 0 && (
            <button onClick={() => setVerBaixas(true)} className="font-semibold text-azul-escuro">
              Ver mesmo assim
            </button>
          )}
        </p>
      ) : (
        <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1 [scrollbar-width:none]">
          {cartoes.map((s) => {
            const i = s.imoveis_mercado;
            const zona = i.freguesia ? i.freguesia.replace(/^União das freguesias de /, "") : i.concelho;
            const meta = [i.tipologia, i.area_m2 ? `${Math.round(i.area_m2)} m²` : null, zona, NOMES_PORTAL[i.portal] ?? i.portal].filter(Boolean).join(" · ");
            const descida = i.preco_anterior && i.preco ? i.preco_anterior - i.preco : 0;
            const whats = telemovel ? linkWhatsapp(telemovel, mensagemImovel(nome, i)) : null;
            const ids = [s.id, ...s.repetidos.map((x) => x.id)];
            return (
              <li key={s.id} className="flex w-[82%] max-w-[320px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-linha bg-white">
                <a href={i.link} target="_blank" rel="noopener noreferrer" className="relative block aspect-[16/9] overflow-hidden bg-black/5">
                  <Foto src={i.foto} alt={i.titulo ?? "Imóvel"} />
                  {s.nota != null && <span className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-xs font-bold ${corNota(s.nota)}`}>{s.nota}/10</span>}
                  {descida > 0 && <span className="absolute right-2 top-2 rounded-full bg-ambar-fundo px-2.5 py-1 text-xs font-semibold text-ambar-texto">Baixou {eur(descida)}</span>}
                  {s.estado === "enviada" && <span className="absolute bottom-2 left-2 rounded-full bg-verde-suave px-2.5 py-1 text-xs font-semibold text-tinta">Enviado</span>}
                </a>
                <div className="flex flex-1 flex-col gap-1.5 p-3">
                  <p className="text-lg font-bold leading-tight text-tinta">{i.preco ? eur(i.preco) : "Preço por saber"}</p>
                  <p className="line-clamp-2 text-sm font-medium leading-snug text-tinta">{i.titulo}</p>
                  {meta && <p className="text-xs text-secundario">{meta}</p>}
                  {!!s.fora?.length && <p className="self-start rounded-full bg-ambar-fundo px-2.5 py-0.5 text-xs font-semibold text-ambar-texto">{s.fora.join(", ")}</p>}
                  {s.repetidos.length > 0 && (
                    <p className="text-xs text-secundario">
                      Também em:{" "}
                      {s.repetidos.map((r, n) => (
                        <a key={r.id} href={r.imoveis_mercado.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-azul-escuro">
                          {n ? ", " : ""}
                          {NOMES_PORTAL[r.imoveis_mercado.portal] ?? r.imoveis_mercado.portal}
                        </a>
                      ))}
                    </p>
                  )}
                  {s.porque && <p className="text-sm leading-snug text-tinta">{s.porque}</p>}
                  {s.confirmar && <p className="line-clamp-3 text-xs leading-snug text-ambar-texto">A confirmar: {s.confirmar.replace(/^confirmar( se)?:?\s*/i, "")}</p>}
                  <div className="mt-auto flex gap-2 pt-2">
                    <a
                      href={i.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[40px] flex-1 items-center justify-center rounded-full border border-linha text-sm font-semibold text-tinta"
                    >
                      Ver anúncio
                    </a>
                    {whats && (
                      <button
                        onClick={() => {
                          window.open(whats, "_blank", "noopener");
                          envio.pedir({ compradorId, nome, ids, imoveis: [{ link: i.link, titulo: i.titulo, preco: i.preco }] });
                        }}
                        className="min-h-[40px] flex-1 rounded-full bg-tinta text-sm font-semibold text-white"
                      >
                        WhatsApp
                      </button>
                    )}
                    <button onClick={() => remover(s)} aria-label="Não serve" className="min-h-[40px] w-10 shrink-0 rounded-full bg-black/5 text-secundario">
                      ✕
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
          {baixas > 0 && !verBaixas && (
            <li className="flex w-40 shrink-0 snap-start items-center">
              <button onClick={() => setVerBaixas(true)} className="min-h-[44px] w-full rounded-2xl bg-black/5 px-3 text-sm font-semibold text-secundario">
                Ver mais {baixas} com nota baixa
              </button>
            </li>
          )}
        </ul>
      )}
      {envio.elemento}
      {removido && !envio.elemento && <PainelRemovido key={removido.chave} ids={removido.ids} onFechar={() => setRemovido(null)} onDesfazer={() => desfazer(removido.ids)} />}
    </section>
  );
}
