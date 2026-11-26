"use client";

import { useEffect, useState } from "react";
import { euros, paraCentimos } from "@/lib/dinheiro";
import { calcular, precosVizinhos, VIDA_SEM_SAIDA, type EntradasCalculadora } from "@/lib/comercial";

// Calculadora "e se": muda o preço, os clientes, os custos e o custo de os ganhar, e vê logo o que dá.
// Não guarda nada na base de dados: os números ficam só neste browser (para voltar a abrir onde se ficou).

export type Predefinicao = { id: string; nome: string; unidades: string; preco: number; arranque: number; variavel: number; saida: number };

type Campos = Record<keyof EntradasCalculadora, string> & { modelo: string };

const CHAVE = "torre-calculadora-v1";

/** Escalas fixas das barras de preço e de clientes, por produto (em euros e em clientes). */
const ESCALAS: Record<string, { preco: number; passo: number; clientes: number }> = {
  cockpit: { preco: 500, passo: 5, clientes: 200 },
  cpcv: { preco: 1500, passo: 10, clientes: 50 },
  painel: { preco: 2000, passo: 10, clientes: 50 },
};
const ESCALA_LIVRE = { preco: 1000, passo: 10, clientes: 200 };
const campo = "w-full min-w-0 rounded-xl border border-linha bg-white px-3 py-2 text-base outline-none focus:border-azul focus:ring-2 focus:ring-azul/20 numero";

const ed = (c: number) => (c / 100).toFixed(2).replace(".", ",").replace(/,00$/, "");
const pc = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const um = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
const eur = (s: string) => Math.max(0, paraCentimos(s) ?? 0);
const num = (s: string) => {
  const n = Number(String(s).replace(",", ".").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};
const meses = (n: number) => (n < 1 ? "menos de 1 mês" : `${um(Math.round(n * 10) / 10)} ${Math.round(n * 10) === 10 ? "mês" : "meses"}`);

function iniciais(pre: Predefinicao, base: { fixos: number; marketing: number; cpl: number; conversao: number }): Campos {
  return {
    modelo: pre.id,
    preco: ed(pre.preco),
    arranque: ed(pre.arranque),
    variavel: ed(pre.variavel),
    saida: pc(pre.saida),
    clientes: "20",
    fixos: ed(base.fixos),
    marketing: ed(base.marketing),
    objetivo: "2000",
    cpl: ed(base.cpl),
    conversao: pc(base.conversao),
    extra: "0",
  };
}

export default function Calculadora({
  predefinicoes,
  fixos,
  marketing,
  real,
}: {
  predefinicoes: Predefinicao[];
  fixos: number;
  marketing: number;
  /** O que o funil já mostra (null sem dados que cheguem). */
  real: { cpl: number | null; conversao: number | null; leads: number; fechados: number };
}) {
  const base = { fixos, marketing, cpl: real.cpl ?? 1500, conversao: real.conversao ?? 10 };
  const [c, setC] = useState<Campos>(() => iniciais(predefinicoes[0], base));
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE) ?? "null");
      if (v && typeof v === "object") setC((x) => ({ ...x, ...v }));
    } catch {}
    setCarregado(true);
  }, []);
  useEffect(() => {
    if (!carregado) return;
    try {
      localStorage.setItem(CHAVE, JSON.stringify(c));
    } catch {}
  }, [c, carregado]);

  const pre = predefinicoes.find((p) => p.id === c.modelo);
  const unidades = pre?.unidades ?? "clientes";
  const e: EntradasCalculadora = {
    preco: eur(c.preco),
    arranque: eur(c.arranque),
    variavel: eur(c.variavel),
    saida: Math.min(100, num(c.saida)),
    clientes: Math.round(num(c.clientes)),
    fixos: eur(c.fixos),
    marketing: eur(c.marketing),
    objetivo: eur(c.objetivo),
    cpl: eur(c.cpl),
    conversao: Math.min(100, num(c.conversao)),
    extra: eur(c.extra),
  };
  const r = calcular(e);
  const vizinhos = precosVizinhos(e.preco).map((preco) => ({ preco, r: calcular({ ...e, preco }) }));

  const mudar = (k: keyof Campos) => (ev: React.ChangeEvent<HTMLInputElement>) => setC((x) => ({ ...x, [k]: ev.target.value }));
  const escolher = (p: Predefinicao) =>
    setC((x) => ({ ...x, modelo: p.id, preco: ed(p.preco), arranque: ed(p.arranque), variavel: ed(p.variavel), saida: pc(p.saida) }));
  const repor = () => setC(iniciais(pre ?? predefinicoes[0], base));

  const escala = ESCALAS[c.modelo] ?? ESCALA_LIVRE;
  const definir = (k: keyof Campos, v: string) => setC((x) => ({ ...x, [k]: v }));
  const comum = { c, mudar, definir };


  const corRacio = r.racio === null ? "text-tinta" : r.racio >= 3 ? "text-verde" : "text-ambar-texto";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      {/* Entradas */}
      <section className="space-y-5 rounded-3xl border border-linha bg-white p-5 lg:sticky lg:top-4" aria-label="Pressupostos da calculadora">
        <div>
          <p className="mb-2 text-sm font-medium text-tinta">Começar a partir de</p>
          <div className="flex flex-wrap gap-2">
            {predefinicoes.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => escolher(p)}
                aria-pressed={c.modelo === p.id}
                className={`min-h-[36px] rounded-full border px-3 text-sm font-semibold ${c.modelo === p.id ? "border-azul bg-azul-suave text-azul" : "border-linha text-tinta hover:bg-black/5"}`}
              >
                {p.nome}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-secundario">Os botões põem o preço, o arranque e a saída do plano. Depois mexe à vontade: nada disto muda o plano.</p>
        </div>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-base font-semibold text-tinta">A subscrição</legend>
          <Campo {...comum} k="preco" rotulo={`Mensalidade por ${unidades === "consultores" ? "consultor" : "cliente"}`} sufixo="€/mês" barra={{ max: escala.preco, passo: escala.passo, euros: true }} />
          <div className="grid grid-cols-2 gap-3">
            <Campo {...comum} k="arranque" rotulo="Arranque" sufixo="€" nota="Pago uma vez" />
            <Campo {...comum} k="variavel" rotulo="Custo por cliente" sufixo="€/mês" nota="Servidores, IA" />
          </div>
          <Campo {...comum} k="saida" rotulo="Saem por mês" sufixo="%" barra={{ max: 20, passo: 0.5 }} nota={e.saida > 0 ? `Cada cliente fica em média ${um(r.vida)} meses` : `Sem saída conta-se ${VIDA_SEM_SAIDA} meses`} />
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-base font-semibold text-tinta">Quantos clientes</legend>
          <Campo {...comum} k="clientes" rotulo={`${unidades[0].toUpperCase()}${unidades.slice(1)} a pagar`} sufixo="" barra={{ max: escala.clientes, passo: 1 }} />
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-base font-semibold text-tinta">A empresa, por mês</legend>
          <Campo {...comum} k="fixos" rotulo="Custos fixos" sufixo="€" />
          <Campo {...comum} k="marketing" rotulo="Marketing (anúncios, eventos, deslocações)" sufixo="€" barra={{ max: 3000, passo: 10, euros: true }} />
          <Campo {...comum} barra={{ max: 10000, passo: 250, euros: true }} k="objetivo" rotulo="Lucro que querem tirar" sufixo="€/mês" nota="Depois de pagar tudo, antes de impostos" />
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-base font-semibold text-tinta">Ganhar um cliente</legend>
          <Campo {...comum} barra={{ max: 200, passo: 1, euros: true }} k="cpl" rotulo="Custo por lead" sufixo="€" nota={real.cpl !== null ? `Real: ${euros(real.cpl)}` : "Estimativa"} />
          <Campo {...comum} barra={{ max: 50, passo: 1 }} k="conversao" rotulo="Leads que fecham" sufixo="%" nota={real.conversao !== null ? `Real: ${real.conversao}% de ${real.fechados}` : "Estimativa"} />
          <Campo {...comum} k="extra" rotulo="Outros custos por cliente" sufixo="€" nota="Comissão de parceiro, deslocação, oferta" />
        </fieldset>

        <button type="button" onClick={repor} className="text-sm font-semibold text-azul hover:underline">Repor os valores do plano</button>
      </section>

      {/* Resultados */}
      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
          <Indicador legenda={`Mensalidades com ${e.clientes} ${unidades}`} valor={euros(r.mrr)} nota={`${euros(r.mrr * 12)} por ano`} />
          <Indicador legenda="Resultado por mês" valor={euros(r.resultado)} negativo={r.resultado < 0} nota={r.resultado < 0 ? "Ainda não paga os custos" : r.resultado < e.objetivo ? `Faltam ${euros(e.objetivo - r.resultado)} para o lucro que querem` : `${euros(r.resultado - e.objetivo)} acima do lucro que querem`} />
          <Indicador legenda="Para pagar tudo" valor={r.paraTudo === null ? "Nunca" : String(r.paraTudo)} unidade={r.paraTudo === null ? undefined : unidades} nota={r.paraFixos === null ? "A margem é zero" : `${r.paraFixos} só para os fixos`} />
          <Indicador legenda="Para o lucro que querem" valor={r.paraObjetivo === null ? "Nunca" : String(r.paraObjetivo)} unidade={r.paraObjetivo === null ? undefined : unidades} nota={r.paraObjetivo === null ? "" : `${euros(r.paraObjetivo * e.preco)} de mensalidades`} />
        </div>

        <section className="rounded-3xl border border-linha bg-white p-5">
          <h2 className="mb-3 text-lg font-semibold text-tinta">Que preço precisam com {e.clientes} {unidades}</h2>
          {e.clientes > 0 ? (
            <dl className="numero grid gap-3 text-sm sm:grid-cols-2">
              <Linha rotulo="Para pagar os custos e o marketing" valor={`${euros(r.precoTudo ?? 0)} por mês`} />
              <Linha rotulo="Para tirar também o lucro que querem" valor={`${euros(r.precoObjetivo ?? 0)} por mês`} forte />
            </dl>
          ) : (
            <p className="text-sm text-secundario">Põe um número de clientes.</p>
          )}
          <p className="mt-3 text-sm text-secundario">
            Cada {unidades === "consultores" ? "consultor" : "cliente"} deixa {euros(r.margem)} por mês depois do custo de o servir.
            {e.arranque > 0 && ` O arranque (${euros(e.arranque)}) não entra nestas contas: ajuda a pagar o custo de ganhar o cliente.`}
          </p>
        </section>

        <section className="rounded-3xl border border-linha bg-white p-5">
          <h2 className="mb-3 text-lg font-semibold text-tinta">Quanto custa ganhar um cliente</h2>
          <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
            <Indicador legenda="Custo por cliente ganho" valor={r.cac === null ? "-" : euros(r.cac)} nota={r.leadsPorCliente === null ? "Põe a % de leads que fecham" : `${um(Math.round(r.leadsPorCliente * 10) / 10)} leads por cliente`} />
            <Indicador legenda="Valor de um cliente" valor={euros(r.ltv)} nota={`Em ${um(r.vida)} meses`} />
            <Indicador legenda="Máximo para o ganhar" valor={euros(r.cacMaximo)} nota="Um terço do valor" />
            <Indicador legenda="Recupera o custo em" valor={r.retorno === null ? "-" : r.retorno < 1 ? "< 1" : um(Math.round(r.retorno * 10) / 10)} unidade={r.retorno === null ? undefined : r.retorno < 1 || Math.round(r.retorno * 10) === 10 ? "mês" : "meses"} nota="De margem mensal" />
          </div>
          {r.racio !== null && (
            <p className={`mt-3 text-sm font-semibold ${corRacio}`}>
              {r.racio >= 3
                ? `Saudável: cada cliente vale ${um(Math.round(r.racio * 10) / 10)} vezes o que custa ganhá-lo.`
                : r.racio >= 1
                  ? `Apertado: cada cliente vale só ${um(Math.round(r.racio * 10) / 10)} vezes o que custa. O habitual é pelo menos 3 vezes: baixar o custo por lead, fechar mais leads ou subir o preço.`
                  : "Perde-se dinheiro em cada cliente ganho: custa mais a ganhar do que deixa durante a vida."}
            </p>
          )}
        </section>

        <section className="rounded-3xl border border-linha bg-white p-5">
          <h2 className="mb-3 text-lg font-semibold text-tinta">Quanto tempo até lá</h2>
          {r.novosPorMes === null || e.marketing === 0 ? (
            <p className="text-sm text-secundario">Põe o marketing por mês, o custo por lead e a % de leads que fecham para ver quantos clientes o orçamento traz.</p>
          ) : (
            <dl className="numero grid gap-3 text-sm sm:grid-cols-2">
              <Linha rotulo={`Com ${euros(e.marketing)} por mês entram`} valor={`${um(Math.round(r.novosPorMes * 10) / 10)} ${unidades} por mês`} forte />
              <Linha rotulo={`Para não perder ${e.clientes} ${unidades} precisam`} valor={`${um(Math.round(r.paraManter * 10) / 10)} novos por mês`} />
              <Linha rotulo="Os clientes param de crescer em" valor={r.teto === null ? "Não param (sem saída)" : `${Math.round(r.teto)} ${unidades}`} />
              <Linha
                rotulo="Chegam ao lucro que querem em"
                valor={r.mesesObjetivo === null ? (r.paraObjetivo === null ? "-" : "Não chegam com este orçamento") : meses(r.mesesObjetivo)}
                aviso={r.mesesObjetivo === null && r.paraObjetivo !== null}
              />
            </dl>
          )}
          <p className="mt-3 text-sm text-secundario">Conta só os clientes pagos pelo marketing, a começar do zero. Indicações e vendas diretas dos sócios vêm por cima.</p>
        </section>

        {vizinhos.length > 1 && (
          <section className="rounded-3xl border border-linha bg-white p-5">
            <h2 className="mb-3 text-lg font-semibold text-tinta">E se mudarem o preço</h2>
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="numero w-full min-w-[480px] text-left text-sm [&_td]:whitespace-nowrap">
                <thead>
                  <tr className="border-b border-linha text-secundario">
                    <th scope="col" className="py-2 pr-3 font-semibold">Mensalidade</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Pagar tudo</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Lucro que querem</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Resultado com {e.clientes}</th>
                    <th scope="col" className="py-2 text-right font-semibold">Vale / custa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {vizinhos.map(({ preco, r: v }) => (
                    <tr key={preco} className={preco === e.preco ? "bg-azul-suave" : ""}>
                      <th scope="row" className="py-2 pl-2 pr-3 font-semibold text-tinta">
                        <button type="button" onClick={() => setC((x) => ({ ...x, preco: ed(preco) }))} className="hover:text-azul hover:underline">{euros(preco)}</button>
                      </th>
                      <td className="py-2 pr-3 text-right">{v.paraTudo ?? "-"}</td>
                      <td className="py-2 pr-3 text-right font-semibold text-tinta">{v.paraObjetivo ?? "-"}</td>
                      <td className={`py-2 pr-3 text-right ${v.resultado < 0 ? "text-ambar-texto" : "text-verde"}`}>{euros(v.resultado)}</td>
                      <td className={`py-2 pr-2 text-right ${v.racio === null ? "" : v.racio >= 3 ? "text-verde" : "text-ambar-texto"}`}>{v.racio === null ? "-" : `${um(Math.round(v.racio * 10) / 10)}x`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-secundario">Número de {unidades} em cada coluna. Carrega num preço para o experimentar. «vale / custa»: valor do cliente a dividir pelo custo de o ganhar (3x ou mais é saudável).</p>
          </section>
        )}

        <p className="text-sm text-secundario">Valores sem IVA. O resultado não conta salários dos sócios (é para isso o «lucro que querem»), nem IRC. Estas contas ficam só neste browser e não mudam o plano.</p>
      </div>
    </div>
  );
}

type Barra = { max: number; passo: number; euros?: boolean };

function Campo({
  k,
  rotulo,
  nota,
  sufixo,
  c,
  mudar,
  definir,
  barra,
}: {
  k: keyof EntradasCalculadora;
  rotulo: string;
  nota?: string;
  sufixo: string;
  c: Campos;
  mudar: (k: keyof Campos) => (ev: React.ChangeEvent<HTMLInputElement>) => void;
  definir: (k: keyof Campos, v: string) => void;
  barra?: Barra;
}) {
  const atual = barra ? (barra.euros ? eur(c[k]) / 100 : num(c[k])) : 0;
  const extremo = (v: number) => (barra?.euros ? `${v.toLocaleString("pt-PT")} €` : `${v.toLocaleString("pt-PT")}${sufixo === "%" ? "%" : ""}`);
  return (
    <div className="min-w-0">
      <label htmlFor={`calc-${k}`} className="mb-1 block text-sm font-medium text-tinta">{rotulo}</label>
      <div className="relative">
        <input id={`calc-${k}`} inputMode="decimal" value={c[k]} onChange={mudar(k)} className={`${campo} pr-14`} />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-secundario">{sufixo}</span>
      </div>
      {barra && (
        <div className="mt-2">
          <input
            type="range"
            aria-label={rotulo}
            min={0}
            max={barra.max}
            step={barra.passo}
            value={Math.min(atual, barra.max)}
            onChange={(ev) => {
              const v = Number(ev.target.value);
              definir(k, barra.euros ? ed(Math.round(v * 100)) : String(v).replace(".", ","));
            }}
            className="block w-full accent-azul"
          />
          <div className="numero flex justify-between text-[11px] text-secundario" aria-hidden="true">
            <span>{extremo(0)}</span>
            <span>{atual > barra.max ? `acima de ${extremo(barra.max)}` : extremo(barra.max)}</span>
          </div>
        </div>
      )}
      {nota && <p className="mt-1 text-xs text-secundario">{nota}</p>}
    </div>
  );
}

function Indicador({ legenda, valor, unidade, nota, negativo = false }: { legenda: string; valor: string; unidade?: string; nota?: string; negativo?: boolean }) {
  return (
    <div className="quadro-glossy min-w-0 rounded-3xl p-4">
      <p className="text-sm font-medium text-secundario">{legenda}</p>
      <p className={`numero mt-1 break-words text-xl font-bold leading-tight tracking-tight sm:text-2xl ${negativo ? "text-ambar-texto" : "text-tinta"}`}>
        {valor}
        {unidade && <span className="ml-1.5 text-base font-semibold tracking-normal">{unidade}</span>}
      </p>
      {nota && <p className="mt-1 text-xs text-secundario">{nota}</p>}
    </div>
  );
}

function Linha({ rotulo, valor, forte = false, aviso = false }: { rotulo: string; valor: string; forte?: boolean; aviso?: boolean }) {
  return (
    <div className="rounded-2xl bg-black/[0.03] px-4 py-3">
      <dt className="text-secundario">{rotulo}</dt>
      <dd className={`mt-0.5 text-base ${forte ? "font-semibold" : ""} ${aviso ? "text-ambar-texto" : "text-tinta"}`}>{valor}</dd>
    </div>
  );
}
