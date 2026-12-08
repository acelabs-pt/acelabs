"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import SwipeLinha from "@/components/gestos/SwipeLinha";
import { Foto, NOMES_PORTAL, eur } from "@/components/mercado/ImoveisMercado";
import { useToast } from "@/components/Toast";
import { sbBrowser } from "@/lib/supabase-browser";
import { linkWhatsapp } from "@/lib/whatsapp";
import { escolherDez, mensagemImovel, type SugestaoMercado } from "@/lib/mercado";
import { desvios, POUCOS } from "@/lib/mercado-quase";
import { registarEnvio } from "@/lib/mercado-envio";
import type { PerfilComprador, Zona } from "@/lib/oportunidades";

// Procurar imóveis: 10 anúncios de cada vez para os compradores que ainda procuram. Deslizar para a direita envia por
// WhatsApp, para a esquerda tira da lista; quando um sai, entra o seguinte.
const A_PROCURAR = ["lead_qualificada", "imoveis_enviados", "visitas_realizadas", "propostas_efetuadas"];

type Comprador = { id: string; nome: string; telemovel: string | null };
type Item = SugestaoMercado & { fora: string[] };
type Cartao = Item & { repetidos: Item[] };
type LinhaComprador = PerfilComprador & { id: string; contactos: { nome: string; telemovel: string | null } | null; comprador_zonas: Zona[] };

export default function ProcurarImoveis() {
  const { avisar } = useToast();
  const [compradores, setCompradores] = useState<Map<string, Comprador> | null>(null);
  const [sugestoes, setSugestoes] = useState<Item[]>([]);
  const [so, setSo] = useState<string | null>(null); // filtro por comprador
  const [aProcurar, setAProcurar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const sb = sbBrowser();
    const { data: cs, error } = await sb
      .from("compradores")
      .select("id, tipo_imovel, tipologia_minima, expectativa_valor, orcamentos, contactos(nome, telemovel), comprador_zonas(distrito, concelho, freguesia)")
      .in("estado", A_PROCURAR);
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

  // Ao entrar: mostra o que já há e procura (com nota da IA) para os compradores com poucos anúncios avaliados.
  const feito = useRef(false);
  useEffect(() => {
    if (feito.current) return;
    feito.current = true;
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

  async function marcar(cartao: Cartao, estado: "nova" | "enviada" | "descartada") {
    const ids = [cartao.id, ...cartao.repetidos.map((x) => x.id)]; // os repetidos do mesmo imóvel mudam juntos
    setSugestoes((v) => v.map((s) => (ids.includes(s.id) ? { ...s, estado } : s)));
    const { error } = await sbBrowser().from("sugestoes_mercado").update({ estado }).in("id", ids);
    if (error) {
      avisar("Não ficou guardado. Tenta outra vez.");
      await carregar();
    }
  }

  function remover(cartao: Cartao) {
    marcar(cartao, "descartada");
    avisar("Anúncio removido.", { rotulo: "Desfazer", onAcao: () => marcar(cartao, "nova") });
  }

  function enviar(cartao: Cartao, c: Comprador) {
    if (!c.telemovel) return avisar(`${c.nome} não tem telemóvel na ficha.`);
    window.open(linkWhatsapp(c.telemovel, mensagemImovel(c.nome, cartao.imoveis_mercado)), "_blank", "noopener");
    marcar(cartao, "enviada");
    const envio = registarEnvio(c.id, cartao.imoveis_mercado);
    avisar(`Enviado: ficou na ficha de ${c.nome.split(" ")[0]}.`, {
      rotulo: "Desfazer",
      onAcao: () => {
        marcar(cartao, "nova");
        envio.then((e) => e.anular());
      },
    });
  }

  const porVer = sugestoes.filter((s) => s.estado === "nova");
  const nomes = [...new Set(porVer.map((s) => s.comprador_id))].map((id) => compradores?.get(id)).filter((c): c is Comprador => !!c);
  const escolhido = nomes.some((c) => c.id === so) ? so : null;
  // os certos primeiro; os quase só preenchem o que faltar até 10
  const filtradas = porVer.filter((s) => !escolhido || s.comprador_id === escolhido);
  const certas = escolherDez(filtradas.filter((s) => !s.fora.length));
  const dez = [...certas, ...escolherDez(filtradas.filter((s) => s.fora.length), 10 - certas.length)] as Cartao[];

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight text-tinta">
          Procurar imóveis
          <span className="rounded-full bg-ambar-fundo px-2 py-0.5 text-[11px] font-semibold tracking-normal text-ambar-texto">Em testes</span>
        </h1>
        <p className="text-sm text-secundario">Desliza para a direita para enviar, para a esquerda para remover.</p>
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
            {compradores.size ? "Não há anúncios por ver. Quando chegar um que sirva aos teus compradores, aparece aqui." : "Ainda não tens compradores a procurar. Cria um com a zona e o orçamento."}
            <Link href="/crm/compradores" className="mt-3 block font-semibold text-azul-escuro">
              Ver compradores
            </Link>
          </div>
        )
      ) : (
        <ul className="space-y-3">
          {dez.map((s) => {
            const i = s.imoveis_mercado;
            const c = compradores.get(s.comprador_id)!;
            const zona = i.freguesia ? i.freguesia.replace(/^União das freguesias de /, "") : i.concelho;
            const meta = [i.tipologia, i.area_m2 ? `${Math.round(i.area_m2)} m²` : null, zona, NOMES_PORTAL[i.portal] ?? i.portal].filter(Boolean).join(" · ");
            return (
              <li key={s.id}>
                <SwipeLinha
                  direita={{ rotulo: "Enviar", classe: "bg-verde-suave text-tinta", onAcao: () => enviar(s, c) }}
                  esquerda={{ rotulo: "Remover", classe: "bg-red-50 text-red-700", onAcao: () => remover(s) }}
                >
                  <article className="rounded-2xl border border-linha bg-white p-3">
                    <p className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <Link href={`/crm/compradores/${c.id}`} className="min-w-0 truncate font-semibold text-azul-escuro">
                        Para {c.nome}
                      </Link>
                      {s.nota != null && <span className="shrink-0 rounded-full bg-azul-suave px-2 py-0.5 font-bold text-azul-escuro">{s.nota}/10</span>}
                    </p>
                    <a href={i.link} target="_blank" rel="noopener noreferrer" className="flex gap-3">
                      <span className="relative block h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-black/5">
                        <Foto src={i.foto} alt="" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-bold leading-tight text-tinta">{i.preco ? eur(i.preco) : "Preço por saber"}</span>
                        <span className="line-clamp-2 text-sm font-medium leading-snug text-tinta">{i.titulo}</span>
                        <span className="mt-1 block text-xs text-secundario">{meta}</span>
                      </span>
                    </a>
                    {!!s.fora.length && <p className="mt-2 inline-block rounded-full bg-ambar-fundo px-2.5 py-0.5 text-xs font-semibold text-ambar-texto">{s.fora.join(", ")}</p>}
                    {s.porque && <p className="mt-2 line-clamp-2 text-sm leading-snug text-tinta">{s.porque}</p>}
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => enviar(s, c)} className="min-h-[40px] flex-1 rounded-full bg-tinta text-sm font-semibold text-white">
                        Enviar
                      </button>
                      <button onClick={() => remover(s)} className="min-h-[40px] flex-1 rounded-full bg-black/5 text-sm font-semibold text-tinta">
                        Remover
                      </button>
                    </div>
                  </article>
                </SwipeLinha>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
