"use client";

import { useState } from "react";
import Cartao from "@/components/dashboard/Cartao";
import { IconeMetas } from "@/components/dashboard/Icones";
import MetasForm from "@/components/dashboard/MetasForm";
import { sbBrowser } from "@/lib/supabase-browser";
import ArcoAngariacoes from "@/components/dashboard/metas/ArcoAngariacoes";
import IndicadorFaturacao from "@/components/dashboard/metas/IndicadorFaturacao";
import AtividadeComercial from "@/components/dashboard/metas/AtividadeComercial";
import { IconeAperto, IconeCasa, IconePessoas } from "@/components/dashboard/metas/IconesMetas";
import { METRICAS, metaDoPeriodo, plural, type Metas as MetasT, type Metrica, type Periodo } from "@/lib/metricas";
import { feitos, type Dados } from "@/lib/painel";
import { inicioDoDia, semanaISO } from "@/lib/datas";

const PERIODOS: [Periodo, string][] = [
  ["semana", "Semana"],
  ["mes", "Mês"],
  ["trimestre", "Trimestre"],
  ["ano", "Ano"],
];

// Atividade comercial: nome mostrado e símbolo de cada uma (Lucide: House, Users, Handshake)
const ATIVIDADES: { id: Metrica; nome: string; icone: (px: number) => React.ReactNode }[] = [
  { id: "visitas", nome: "Visitas", icone: (px) => <IconeCasa tamanho={px} /> },
  { id: "reunioes_angariacao", nome: "Pré-angariações", icone: (px) => <IconePessoas tamanho={px} /> },
  { id: "transacoes", nome: "Transações", icone: (px) => <IconeAperto tamanho={px} /> },
];

export default function Metas({ dados, onAlterado, plano = false }: { dados: Dados; onAlterado: () => void; plano?: boolean }) {
  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const [editar, setEditar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const m = dados.metas;
  const definidas = Object.values(m.anual).some((v) => v != null) || m.faturacaoAnual != null;
  const f = feitos(dados, periodo);

  const metaSemanal = (k: "visitas" | "reunioes_angariacao") => (m.anual[k] == null ? 0 : metaDoPeriodo(m.anual[k]!, "semana", m.semanasUteis));

  async function guardar(novas: MetasT) {
    setErro(null);
    const sb = sbBrowser();
    const linhas = METRICAS.map((x) => ({
      ano: novas.ano,
      metrica: x.id,
      valor_anual: Math.round(novas.anual[x.id] ?? 0),
      taxa_conversao: x.id === "visitas" ? novas.visitasPorTransacao : x.id === "reunioes_angariacao" ? novas.reunioesPorAngariacao : null,
    }));
    const r1 = await sb.from("metas").upsert(linhas, { onConflict: "empresa_id,ano,metrica" });
    const r2 = await sb.from("metas_config").upsert({ ano: novas.ano, semanas_uteis: novas.semanasUteis, faturacao_anual: novas.faturacaoAnual });
    if (r1.error || r2.error) return setErro(`Não foi possível guardar as metas. (${(r1.error ?? r2.error)?.message})`);
    setEditar(false);
    onAlterado();
  }

  // Sugestão do desenho: não encher o calendário sozinho; perguntar semana a semana.
  async function decidirSemana(poe: boolean) {
    setErro(null);
    const sb = sbBrowser();
    const semana = semanaISO(new Date());
    if (poe) {
      const v = Math.ceil(metaSemanal("visitas"));
      const r = Math.ceil(metaSemanal("reunioes_angariacao"));
      const partes = [v > 0 ? plural(v, "visita", "visitas") : "", r > 0 ? plural(r, "reunião de angariação", "reuniões de angariação") : ""].filter(Boolean);
      const { error } = await sb.from("tarefas").insert({
        titulo: `Metas da semana: ${partes.join(" e ")}`,
        tipo: "tarefa",
        inicio: inicioDoDia(new Date()).toISOString(),
        origem: "meta",
        chave_automacao: `meta:${semana}`,
      });
      if (error) return setErro("Não foi possível pôr as metas no calendário.");
    }
    const { error } = await sb.from("metas_semanas").upsert({ semana, decisao: poe ? "colocada" : "ignorada" });
    if (error) return setErro("Não foi possível guardar a decisão.");
    onAlterado();
  }

  const perguntar = periodo === "semana" && definidas && dados.decisaoSemana === null && (metaSemanal("visitas") > 0 || metaSemanal("reunioes_angariacao") > 0);

  return (
    <Cartao
      plano={plano}
      icone={<IconeMetas />}
      titulo="Metas"
      acao={
        !editar && (
          <button onClick={() => setEditar(true)} className="text-sm font-medium text-secundario">
            {definidas ? "Editar metas" : "Definir metas"}
          </button>
        )
      }
    >
      {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}

      {editar ? (
        <MetasForm inicial={m} onGuardar={guardar} onCancelar={() => setEditar(false)} />
      ) : (
        <>
          <div className="flex rounded-xl border border-azul/20 bg-black/5 p-1 text-sm font-medium" role="group" aria-label="Período">
            {PERIODOS.map(([v, r]) => (
              <button
                key={v}
                onClick={() => setPeriodo(v)}
                aria-pressed={periodo === v}
                className={`flex-1 rounded-lg py-1 ${periodo === v ? "bg-white font-semibold text-tinta shadow-sm" : "text-secundario"}`}
              >
                {r}
              </button>
            ))}
          </div>

          {perguntar && (
            <div className="flex flex-col gap-2 rounded-xl bg-azul/10 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <p className="min-w-0 text-xs text-tinta sm:flex-1">
                Pôr as metas desta semana no calendário? ({plural(Math.ceil(metaSemanal("visitas")), "visita", "visitas")}, {plural(Math.ceil(metaSemanal("reunioes_angariacao")), "reunião", "reuniões")})
              </p>
              <div className="flex shrink-0 gap-2">
                <button onClick={() => decidirSemana(true)} className="rounded-full border border-azul/40 bg-black/10 px-3 py-1 text-xs font-medium text-tinta hover:bg-black/15">
                  Sim, pôr
                </button>
                <button onClick={() => decidirSemana(false)} className="rounded-full bg-white/80 px-3 py-1 text-xs font-medium text-secundario hover:bg-white">
                  Semana de folga
                </button>
              </div>
            </div>
          )}

          {(() => {
            const objFat = m.faturacaoAnual == null ? null : metaDoPeriodo(m.faturacaoAnual, periodo, m.semanasUteis);
            const objAng = m.anual.angariacoes == null ? null : metaDoPeriodo(m.anual.angariacoes, periodo, m.semanasUteis);
            // Na semana a atividade comercial vem primeiro (é o que se faz no dia a dia); a linha separadora fica sempre no bloco de baixo
            const atividadePrimeiro = periodo === "semana";
            const metaDe = (k: Metrica) => (m.anual[k] == null ? null : metaDoPeriodo(m.anual[k]!, periodo, m.semanasUteis));
            return (
              // muda de período com um pequeno esbatido; os indicadores voltam a encher
              <div key={periodo} className="metas-painel metas-entrar flex flex-col gap-3">
                <div className={`metas-colunas grid grid-cols-2 items-stretch gap-3 ${atividadePrimeiro ? "metas-separada-topo order-last pt-3 sm:pt-4" : ""}`}>
                  <ArcoAngariacoes feito={f.angariacoes} meta={objAng} periodo={periodo} />
                  {/* a semana não tem meta de faturação (como antes) */}
                  <IndicadorFaturacao faturado={f.faturado} meta={periodo === "semana" ? null : objFat} fechado={f.fechadoValor} periodo={periodo} />
                </div>

                <section className={`metas-interior p-3 sm:p-4 ${atividadePrimeiro ? "order-first" : "metas-separada"}`} aria-label="Atividade comercial">
                  <h3 className="mb-3 text-sm font-semibold" style={{ color: "var(--m-texto)" }}>
                    Atividade comercial
                  </h3>
                  <div className="metas-divisorias">
                    {ATIVIDADES.map((a) => (
                      <AtividadeComercial key={a.id} nome={a.nome} icone={a.icone} feito={f[a.id]} meta={metaDe(a.id)} periodo={periodo} />
                    ))}
                  </div>
                </section>
              </div>
            );
          })()}

          {!definidas && <p className="text-xs text-secundario">Ainda não definiste metas. Mostra só o que já fizeste.</p>}
        </>
      )}
    </Cartao>
  );
}
