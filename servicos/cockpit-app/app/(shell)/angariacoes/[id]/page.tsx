"use client";

import { EsqueletoLista } from "@/components/Esqueleto";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { sbBrowser } from "@/lib/supabase-browser";
import Timeline from "@/components/angariacoes/plano/Timeline";
import ResumoExecucao from "@/components/angariacoes/plano/ResumoExecucao";
import ProximasAcoes from "@/components/angariacoes/plano/ProximasAcoes";
import LegendaPlano from "@/components/angariacoes/plano/LegendaPlano";
import { resumoExecucao } from "@/components/angariacoes/plano/estado";
import { IconeCalendarioDias, IconeEtiqueta, IconeRota, IconeVisto } from "@/components/angariacoes/plano/IconesPlano";
import FolhaAcao from "@/components/angariacoes/FolhaAcao";
import {
  ACOES_PADRAO,
  adicionarAcao,
  criarPlano,
  blocoAtual,
  dataDoDia,
  diaDeHoje,
  diaPadraoDoBloco,
  marcarAcao,
  marcarVendido,
  renomearAngariacao,
  moverAcao,
  nBlocos,
  NOME_FOLLOW_UP,
  DIAS_SEMANA,
  FREQUENCIAS_FOLLOW_UP,
  reagendarFollowUps,
  type FrequenciaFollowUp,
  type Acao,
  type AcaoExtra,
  type Angariacao,
} from "@/lib/angariacao";
import { formatarDia, hojeISO } from "@/lib/datas";
import Comissao from "@/components/crm/Comissao";
import Registos from "@/components/angariacoes/Registos";
import ResumoAngariacao from "@/components/angariacoes/ResumoAngariacao";
import AssociarProprietario from "@/components/angariacoes/AssociarProprietario";
import DadosImovel, { imovelDe, imovelParaBd, resumoImovel, type DadosImovelForm } from "@/components/angariacoes/DadosImovel";
import ListaCorrespondencias from "@/components/oportunidades/ListaCorrespondencias";
import { atualizarPorAngariacao, carregarDaAngariacao, responder, type Correspondencia } from "@/lib/oportunidades";
import { linkWhatsapp } from "@/lib/whatsapp";
import { BotaoLigar } from "@/components/crm/BotoesContacto";
import ContornoVetorial from "@/components/ContornoVetorial";

const BLOCOS_POR_VISTA = { mes: 3, trimestre: 9 } as const;
type Vista = "tudo" | "mes" | "trimestre";

const REGIME = { exclusivo: "Em exclusivo", nao_exclusivo: "Não exclusivo" } as const;

export default function PlanoAngariacao() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [ang, setAng] = useState<Angariacao | null>(null);
  const [acoes, setAcoes] = useState<Acao[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<Acao | null>(null);
  const [editar, setEditar] = useState(false);
  const [novaNome, setNovaNome] = useState("");
  const [novaBloco, setNovaBloco] = useState(1);
  const [vista, setVista] = useState<Vista>("tudo");
  const [periodo, setPeriodo] = useState(0);
  const [versaoRegistos, setVersaoRegistos] = useState(0);
  const [aRenomear, setARenomear] = useState(false);
  const [novoNome, setNovoNome] = useState("");

  // montagem do plano
  const [duracao, setDuracao] = useState<120 | 180>(180);
  const [escolhidas, setEscolhidas] = useState<string[]>(ACOES_PADRAO.map((a) => a.nome));
  const [followUps, setFollowUps] = useState(true);
  // Frequência dos follow ups ao proprietário (R5): ao criar o plano e, depois, em "Editar plano".
  const [freqFU, setFreqFU] = useState<FrequenciaFollowUp>("desenho");
  const [diaFU, setDiaFU] = useState(1);
  const [aCriar, setACriar] = useState(false);
  const [corresp, setCorresp] = useState<Correspondencia[]>([]);
  const [editarImovel, setEditarImovel] = useState(false);
  const [imovelForm, setImovelForm] = useState<DadosImovelForm | null>(null);
  const [extras, setExtras] = useState<AcaoExtra[]>([]);
  const [extraNome, setExtraNome] = useState("");
  const [extraBloco, setExtraBloco] = useState(1);

  const carregar = useCallback(async () => {
    const sb = sbBrowser();
    const [r1, r2, cs] = await Promise.all([
      sb
        .from("angariacoes")
        .select("*, proprietarios(id, tipo_imovel, tipologia, distrito, concelho, freguesia, valor, contactos(nome, telemovel))")
        .eq("id", id)
        .single(),
      sb.from("angariacao_acoes").select("*").eq("angariacao_id", id).order("dia"),
      carregarDaAngariacao(id),
    ]);
    setCorresp(cs);
    if (r1.error || !r1.data) {
      setErro("Angariação não encontrada.");
      return;
    }
    const a = r1.data as unknown as Angariacao;
    setAng(a);
    setDuracao(a.duracao_dias);
    const lista = (r2.data ?? []) as Acao[];
    setAcoes(lista);
    setAberta((x) => (x ? lista.find((l) => l.id === x.id) ?? null : null));
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function correr(op: Promise<string | null>) {
    setErro(null);
    const e = await op;
    if (e) setErro(e);
    await carregar();
  }

  // Concluir (próximas ações): o símbolo passa logo a verde na timeline; a gravação é a de sempre (marcarAcao).
  function concluir(a: Acao) {
    setAcoes((xs) => xs.map((x) => (x.id === a.id ? { ...x, feita: true, feita_em: new Date().toISOString() } : x)));
    correr(marcarAcao(a, true));
  }

  if (erro && !ang) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>;
  if (!ang) return <EsqueletoLista n={3} />;

  const dia = diaDeHoje(ang.inicio);
  const cartao = "cartao-vidro space-y-3 rounded-3xl border border-linha bg-white p-5";
  const execucao = resumoExecucao(ang, acoes);
  // ícone do cabeçalho: o mesmo dos cartões do Dashboard
  const iconeCabecalho = "grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[rgb(var(--c-azul-escuro))] to-[rgb(var(--c-azul))] text-white shadow-[0_6px_18px_-4px_rgba(10,132,255,0.7)]";
  const estadoAng = ang.vendido_em
    ? { rotulo: "Vendido", tom: "verde" }
    : dia < 1
    ? { rotulo: "Ainda não começou", tom: "neutro" }
    : dia > ang.duracao_dias
    ? { rotulo: "Contrato terminado", tom: "laranja" }
    : { rotulo: `À venda · dia ${dia} de ${ang.duracao_dias}`, tom: "azul" };

  const nB = ang.duracao_dias / 10;
  const porPeriodo = vista === "tudo" ? nB : BLOCOS_POR_VISTA[vista];
  const nPeriodos = Math.ceil(nB / porPeriodo);
  const periodoAtivo = Math.min(periodo, nPeriodos - 1);
  const de = periodoAtivo * porPeriodo + 1;
  const ate = Math.min(nB, (periodoAtivo + 1) * porPeriodo);
  function mudarVista(v: Vista) {
    const bloco = blocoAtual(ang!.inicio, ang!.duracao_dias) ?? 1;
    setVista(v);
    setPeriodo(v === "tudo" ? 0 : Math.floor((bloco - 1) / BLOCOS_POR_VISTA[v]));
  }

  return (
    <div className="space-y-4">
      <Link href="/angariacoes" className="text-sm font-medium text-azul-escuro">&larr; Angariações</Link>
      {erro && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}

      <ResumoAngariacao ang={ang} versao={versaoRegistos} />

      {acoes.length === 0 ? (
        <section className={cartao}>
          <h2 className="text-sm font-semibold text-tinta">Montar o plano</h2>
          <p className="text-xs text-secundario">
            Escolhe as ações que queres neste plano. Cada uma entra nos blocos de 10 dias do desenho e vai para o calendário.
            Depois podes juntar ou retirar ações.
          </p>
          <div className="flex rounded-xl bg-black/5 p-1 text-sm font-medium">
            {([180, 120] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDuracao(d)}
                className={`flex-1 rounded-lg py-2 ${duracao === d ? "bg-white text-tinta shadow-sm" : "text-tinta/70"}`}
              >
                {d} dias
              </button>
            ))}
          </div>
          {duracao === 120 && (
            <p className="rounded-lg bg-ambar-fundo px-3 py-2 text-xs text-ambar-texto">
              O desenho só mostra a grelha de 180 dias. Nos 120 dias uso os primeiros 12 blocos e as ações dos blocos seguintes ficam de fora.
            </p>
          )}
          <ul className="space-y-1.5">
            {ACOES_PADRAO.map((a) => (
              <li key={a.nome}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={escolhidas.includes(a.nome)}
                    onChange={(e) => setEscolhidas((x) => (e.target.checked ? [...x, a.nome] : x.filter((n) => n !== a.nome)))}
                  />
                  <span className="text-tinta">{a.nome}</span>
                  <span className="text-xs text-secundario">({a.blocos.filter((b) => b <= nBlocos(duracao)).length}x)</span>
                </label>
              </li>
            ))}
            <li>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={followUps} onChange={(e) => setFollowUps(e.target.checked)} />
                <span className="text-tinta">Follow ups ao proprietário (bandeiras)</span>
              </label>
              {followUps && <EscolhaFollowUp freq={freqFU} dia={diaFU} onFreq={setFreqFU} onDia={setDiaFU} />}
            </li>
          </ul>
          <div className="space-y-2 rounded-xl border border-black/10 p-3">
            <h3 className="text-xs font-semibold text-secundario">Juntar outras ações</h3>
            {extras.length > 0 && (
              <ul className="space-y-1">
                {extras.map((e, i) => {
                  const fora = e.bloco > nBlocos(duracao);
                  return (
                    <li key={i} className="flex items-center justify-between gap-2 text-sm">
                      <span className={fora ? "text-secundario line-through" : "text-tinta"}>
                        {e.nome}{" "}
                        <span className="text-xs text-secundario">
                          (dias {(e.bloco - 1) * 10 + 1} a {e.bloco * 10}{fora ? `, fora dos ${duracao} dias` : ""})
                        </span>
                      </span>
                      <button
                        onClick={() => setExtras((x) => x.filter((_, j) => j !== i))}
                        aria-label={`Tirar ${e.nome}`}
                        className="p-1 text-secundario"
                      >
                        &times;
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                value={extraNome}
                onChange={(e) => setExtraNome(e.target.value)}
                placeholder="Nome da ação (ex: Vídeo drone)"
                className="min-w-0 flex-1 basis-40 rounded-xl border border-black/10 px-3 py-2.5 text-sm"
              />
              <select
                value={Math.min(extraBloco, nBlocos(duracao))}
                onChange={(e) => setExtraBloco(Number(e.target.value))}
                className="rounded-xl border border-black/10 bg-white px-2 py-2.5 text-sm"
              >
                {Array.from({ length: nBlocos(duracao) }, (_, i) => i + 1).map((b) => (
                  <option key={b} value={b}>
                    Dias {(b - 1) * 10 + 1} a {b * 10}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!extraNome.trim()}
                onClick={() => {
                  setExtras((x) => [...x, { nome: extraNome.trim(), bloco: Math.min(extraBloco, nBlocos(duracao)) }]);
                  setExtraNome("");
                }}
                className="rounded-xl bg-black/5 px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                Juntar
              </button>
            </div>
          </div>
          <button
            disabled={aCriar}
            onClick={async () => {
              setACriar(true);
              await correr(criarPlano(ang, escolhidas, followUps, duracao, extras, { frequencia: freqFU, diaSemana: diaFU }));
              setACriar(false);
            }}
            className="w-full rounded-xl bg-azul py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {aCriar ? "A criar..." : "Criar plano"}
          </button>
          <ContornoVetorial />
        </section>
      ) : (
        <>
          <section className={`${cartao} plano-painel space-y-4`}>
            <header className="flex items-center gap-3">
              <span className={iconeCabecalho}>
                <IconeRota tamanho={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold leading-tight text-tinta">Plano de comercialização</h2>
                <p className="text-xs text-secundario">
                  {execucao.feitas} de {execucao.total} {execucao.total === 1 ? "ação concluída" : "ações concluídas"}
                </p>
              </div>
              <button
                onClick={() => setEditar((x) => !x)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium ${editar ? "bg-azul text-white" : "bg-black/5"}`}
              >
                {editar ? "Concluir edição" : "Editar plano"}
              </button>
            </header>

            <ResumoExecucao feitas={execucao.feitas} atraso={execucao.atraso} planeadas={execucao.planeadas} total={execucao.total} />
            <ContornoVetorial />
          </section>

          <section className={`${cartao} plano-painel`}>
            <ProximasAcoes ang={ang} acoes={acoes} onConcluir={concluir} onAbrir={setAberta} classeIcone={iconeCabecalho} />
            <ContornoVetorial />
          </section>

          <section className={`${cartao} plano-painel space-y-4`}>
            <header className="flex items-center gap-3">
              <span className={iconeCabecalho}>
                <IconeCalendarioDias tamanho={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold leading-tight text-tinta">Cronograma</h2>
                <p className="text-xs text-secundario">Contrato de {ang.duracao_dias} dias</p>
              </div>
            </header>

            {editar && (
              <p className="text-xs text-secundario">
                Toca num quadrado vazio (+) para juntar a ação a esse bloco. Toca numa ação para a retirar ou mudar de dia.
              </p>
            )}
            {/* o mesmo seletor das Metas do Dashboard */}
            <div className="flex rounded-xl border border-azul/20 bg-black/5 p-1 text-sm font-medium" role="group" aria-label="Período da timeline">
              {([["tudo", "Tudo"], ["mes", "Mês"], ["trimestre", "Trimestre"]] as const).map(([v, rotulo]) => (
                <button
                  key={v}
                  onClick={() => mudarVista(v)}
                  aria-pressed={vista === v}
                  className={`flex-1 rounded-lg py-1 ${vista === v ? "bg-white font-semibold text-tinta shadow-sm" : "text-secundario"}`}
                >
                  {rotulo}
                </button>
              ))}
            </div>
            {vista !== "tudo" && (
              <div className="flex items-center justify-between text-sm">
                <button
                  onClick={() => setPeriodo(periodoAtivo - 1)}
                  disabled={periodoAtivo === 0}
                  aria-label="Período anterior"
                  className="px-3 py-1 text-azul disabled:text-secundario/40"
                >
                  &larr;
                </button>
                <span className="font-medium text-tinta">
                  {vista === "mes" ? "Mês" : "Trimestre"} {periodoAtivo + 1}{" "}
                  <span className="font-normal text-secundario">· dias {(de - 1) * 10 + 1} a {ate * 10}</span>
                </span>
                <button
                  onClick={() => setPeriodo(periodoAtivo + 1)}
                  disabled={periodoAtivo >= nPeriodos - 1}
                  aria-label="Período seguinte"
                  className="px-3 py-1 text-azul disabled:text-secundario/40"
                >
                  &rarr;
                </button>
              </div>
            )}

            <div>
              <Timeline
                ang={ang}
                acoes={acoes}
                editar={editar}
                de={de}
                ate={ate}
                onAbrir={setAberta}
                onVazia={(nome, bloco) => correr(adicionarAcao(ang, nome, bloco, nome === NOME_FOLLOW_UP))}
                onMover={(a, bloco) => correr(moverAcao(ang, a, acoes, diaPadraoDoBloco(bloco, a.follow_up)))}
              />
            </div>
            <LegendaPlano podeArrastar={execucao.planeadas + execucao.atraso > 0} />
            <ContornoVetorial />
          </section>

          {editar && !ang.vendido_em && (
            <section className={cartao}>
              <h3 className="text-sm font-semibold text-tinta">Follow ups ao proprietário</h3>
              <p className="text-xs text-secundario">Muda os follow ups por fazer, de hoje até ao fim do contrato. Os feitos ficam como estão.</p>
              <EscolhaFollowUp freq={freqFU} dia={diaFU} onFreq={setFreqFU} onDia={setDiaFU} />
              <button
                type="button"
                onClick={() => correr(reagendarFollowUps(ang, acoes, { frequencia: freqFU, diaSemana: diaFU }))}
                className="w-full rounded-xl bg-azul py-2.5 text-sm font-semibold text-white"
              >
                Aplicar aos próximos follow ups
              </button>
              <ContornoVetorial />
            </section>
          )}

          {editar && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!novaNome.trim()) return;
                await correr(adicionarAcao(ang, novaNome.trim(), novaBloco));
                setNovaNome("");
              }}
              className={cartao}
            >
              <h3 className="text-sm font-semibold text-tinta">Juntar ação</h3>
              <input
                list="acoes-padrao"
                value={novaNome}
                onChange={(e) => setNovaNome(e.target.value)}
                placeholder="Escolhe uma ação ou escreve uma nova"
                className="w-full rounded-xl border border-black/10 px-3 py-2.5 text-base"
              />
              <datalist id="acoes-padrao">
                {ACOES_PADRAO.map((a) => <option key={a.nome} value={a.nome} />)}
              </datalist>
              <select
                value={novaBloco}
                onChange={(e) => setNovaBloco(Number(e.target.value))}
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-base"
              >
                {Array.from({ length: nBlocos(ang.duracao_dias) }, (_, i) => i + 1).map((b) => (
                  <option key={b} value={b}>
                    Dias {(b - 1) * 10 + 1} a {b * 10}
                  </option>
                ))}
              </select>
              <button type="submit" disabled={!novaNome.trim()} className="w-full rounded-xl bg-azul py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                Juntar ao plano
              </button>
              <ContornoVetorial />
            </form>
          )}

          <section className={`${cartao} plano-painel`}>
            <header className="flex items-center gap-3">
              <span className={iconeCabecalho}>
                <IconeEtiqueta tamanho={19} />
              </span>
              <h2 className="min-w-0 flex-1 text-lg font-bold leading-tight text-tinta">Estado da angariação</h2>
              <span className="plano-estado shrink-0 rounded-full px-2.5 py-1 text-xs font-medium" data-tom={estadoAng.tom}>
                {estadoAng.rotulo}
              </span>
            </header>
            {ang.vendido_em ? (
              <>
                <p className="text-sm text-tinta">Vendido a {formatarDia(new Date(ang.vendido_em + "T00:00:00"))}. As ações por fazer saíram do calendário.</p>
                <Comissao
                  dados={ang}
                  onChange={async (campos) => {
                    const { error } = await sbBrowser().from("angariacoes").update(campos).eq("id", ang.id);
                    if (error) setErro("Não foi possível guardar.");
                    await carregar();
                  }}
                />
                <button onClick={() => correr(marcarVendido(ang, acoes, null))} className="text-sm text-azul underline">
                  Reabrir angariação
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  if (window.confirm("Marcar como vendido? As ações por fazer saem do calendário (podes reabrir).")) {
                    correr(marcarVendido(ang, acoes, hojeISO()));
                  }
                }}
                className="plano-botao-vendido flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold"
              >
                <IconeVisto tamanho={16} traco={2.4} />
                Marcar como vendido
              </button>
            )}
            <ContornoVetorial />
          </section>
        </>
      )}

      <section className={cartao}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {aRenomear ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErro(null);
                  const e1 = await renomearAngariacao(ang, novoNome);
                  if (e1) return setErro(e1);
                  setARenomear(false);
                  await carregar();
                }}
                className="flex items-center gap-2"
              >
                <input
                  autoFocus
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  aria-label="Nome da angariação"
                  className="min-w-0 flex-1 rounded-xl border border-black/10 px-3 py-2 text-base text-tinta"
                />
                <button type="submit" disabled={!novoNome.trim()} className="rounded-xl bg-azul px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  Guardar
                </button>
                <button type="button" onClick={() => setARenomear(false)} className="px-1 text-sm text-secundario">
                  Cancelar
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <h1 className="min-w-0 truncate text-xl font-semibold text-tinta">{ang.titulo}</h1>
                <button
                  onClick={() => {
                    setNovoNome(ang.titulo);
                    setARenomear(true);
                  }}
                  aria-label="Mudar o nome da angariação"
                  title="Mudar o nome"
                  className="shrink-0 rounded-lg p-1.5 text-secundario hover:bg-black/5"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z" />
                    <path d="M14.5 7.5l3 3" />
                  </svg>
                </button>
              </div>
            )}
            {ang.referencia && <p className="text-xs text-secundario">ID {ang.referencia}</p>}
            <p className="text-sm text-secundario">
              {ang.proprietarios?.id ? (
                <Link href={`/crm/proprietarios/${ang.proprietarios.id}`} className="font-medium text-azul-escuro">
                  {ang.proprietarios.contactos.nome}
                </Link>
              ) : (
                ang.proprietarios?.contactos.nome ?? "Sem proprietário ligado"
              )}
              {ang.regime ? ` · ${REGIME[ang.regime]}` : ""}
            </p>
            {ang.proprietarios && (
              <p className="text-sm text-secundario">
                {[
                  ang.proprietarios.tipo_imovel,
                  ang.proprietarios.tipologia,
                  ang.proprietarios.freguesia || ang.proprietarios.concelho || ang.proprietarios.distrito,
                  ang.proprietarios.valor != null ? `${ang.proprietarios.valor.toLocaleString("pt-PT")} EUR` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            <p className="text-sm text-secundario">
              Início {formatarDia(dataDoDia(ang.inicio, 0))} · fim {formatarDia(dataDoDia(ang.inicio, ang.duracao_dias - 1))} ·{" "}
              {ang.vendido_em ? "vendido" : dia < 1 ? "ainda não começou" : dia > ang.duracao_dias ? "contrato terminado" : `dia ${dia} de ${ang.duracao_dias}`}
            </p>
          </div>
          {acoes.length > 0 && (
            <Link href={`/angariacoes/${ang.id}/relatorio`} className="shrink-0 rounded-xl bg-black/5 px-3 py-1.5 text-sm font-medium">
              Relatório
            </Link>
          )}
        </div>
        {ang.proprietarios?.contactos.telemovel && (
          // falar com o proprietário sem sair da angariação (feedback das visitas, relatório)
          <div className="flex gap-2">
            <BotaoLigar tel={ang.proprietarios.contactos.telemovel} rotulo="Ligar ao proprietário" className="flex-1 rounded-full bg-azul py-2.5 text-center text-sm font-semibold text-white" />
            <a
              href={linkWhatsapp(ang.proprietarios.contactos.telemovel)}
              target="_blank"
              rel="noreferrer"
              className="flex-1 rounded-full bg-verde py-2.5 text-center text-sm font-semibold text-tinta"
            >
              WhatsApp
            </a>
          </div>
        )}
        <ContornoVetorial />
      </section>

      {!ang.proprietario_id && <AssociarProprietario angariacaoId={ang.id} onAssociado={carregar} />}

      <section className={cartao}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-sm font-semibold text-tinta">Imóvel</h2>
          {!editarImovel && (
            <button
              onClick={() => {
                setImovelForm(imovelDe(ang));
                setEditarImovel(true);
              }}
              className="shrink-0 rounded-xl bg-black/5 px-3 py-1.5 text-sm font-medium"
            >
              Editar
            </button>
          )}
        </div>
        {editarImovel && imovelForm ? (
          <>
            <DadosImovel valor={imovelForm} onChange={setImovelForm} />
            <button
              onClick={async () => {
                const { error } = await sbBrowser().from("angariacoes").update(imovelParaBd(imovelForm)).eq("id", ang.id);
                if (error) return setErro("Não foi possível guardar o imóvel.");
                await atualizarPorAngariacao(ang.id);
                setEditarImovel(false);
                await carregar();
              }}
              className="w-full rounded-xl bg-azul py-2.5 text-sm font-semibold text-white"
            >
              Guardar imóvel
            </button>
          </>
        ) : (
          <p className="text-sm text-secundario">
            {resumoImovel(ang) || "Sem dados do imóvel. Preenche para encontrarmos compradores com interesse."}
          </p>
        )}
        <ContornoVetorial />
      </section>

      {corresp.length > 0 && (
        <section className={cartao}>
          <h2 className="text-sm font-semibold text-tinta">
            Compradores com interesse ({corresp.filter((x) => x.estado === "nova").length} por rever)
          </h2>
          <ListaCorrespondencias
            itens={corresp}
            mostrar="comprador"
            onResponder={async (x, estado) => {
              await responder(x.id, estado);
              await carregar();
            }}
          />
          <ContornoVetorial />
        </section>
      )}

      <Registos ang={ang} onAlterado={() => setVersaoRegistos((v) => v + 1)} />

      {aberta && (
        <FolhaAcao
          key={aberta.id}
          ang={ang}
          acao={aberta}
          onFechar={() => setAberta(null)}
          onAlternar={() => correr(marcarAcao(aberta, !aberta.feita))}
          onFeedback={async (texto) => {
            await sbBrowser().from("angariacao_acoes").update({ feedback: texto.trim() || null }).eq("id", aberta.id);
            await carregar();
          }}
          onMover={(novoDia) => correr(moverAcao(ang, aberta, acoes, novoDia))}
          onRetirar={async () => {
            if (!window.confirm("Retirar esta ação do plano?")) return;
            await sbBrowser().from("angariacao_acoes").delete().eq("id", aberta.id);
            setAberta(null);
            await carregar();
          }}
        />
      )}

      <button
        onClick={async () => {
          if (!window.confirm("Apagar esta angariação e todo o plano? Não dá para desfazer.")) return;
          await sbBrowser().from("angariacoes").delete().eq("id", ang.id);
          router.push("/angariacoes");
        }}
        className="w-full py-2 text-sm font-medium text-red-700"
      >
        Apagar angariação
      </button>
    </div>
  );
}

// Frequência dos follow ups e, se for fixa, o dia da semana.
function EscolhaFollowUp({
  freq,
  dia,
  onFreq,
  onDia,
}: {
  freq: FrequenciaFollowUp;
  dia: number;
  onFreq: (f: FrequenciaFollowUp) => void;
  onDia: (d: number) => void;
}) {
  const sel = "rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-sm text-tinta";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 pl-6 text-sm">
      <select value={freq} onChange={(e) => onFreq(e.target.value as FrequenciaFollowUp)} aria-label="Frequência dos follow ups" className={sel}>
        {FREQUENCIAS_FOLLOW_UP.map(([v, r]) => (
          <option key={v} value={v}>
            {r}
          </option>
        ))}
      </select>
      {freq !== "desenho" && (
        <>
          <span className="text-secundario">à</span>
          <select value={dia} onChange={(e) => onDia(Number(e.target.value))} aria-label="Dia da semana" className={sel}>
            {DIAS_SEMANA.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  );
}
