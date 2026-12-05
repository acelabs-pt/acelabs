"use client";

import { useState } from "react";
import Link from "next/link";
import Cartao from "@/components/dashboard/Cartao";
import { IconeAgenda } from "@/components/dashboard/Icones";
import type { Dados } from "@/lib/painel";
import type { Tarefa } from "@/lib/types";
import { formatarDia, formatarHora, inicioDaSemana, inicioDoDia, somarDias } from "@/lib/datas";

type Periodo = "hoje" | "semana";
type Filtro = "todos" | "comprador" | "proprietario";

const FILTROS: [Filtro, string][] = [
  ["todos", "Todos"],
  ["comprador", "Compradores"],
  ["proprietario", "Proprietários"],
];

// Dois cartões: "Agenda" só com os filtros, Hoje/Semana e "Abrir calendário", e "Marcações" (visitas e reuniões do período).
// "Tarefas de hoje" saiu a 2026-12-05 (decisão do Miguel: as tarefas aparecem na agenda). Os Seguimentos saíram do Dashboard.
// Tudo vem das tarefas do Calendário. "Todos" inclui também metas, angariações e tarefas criadas à mão.
export default function Hoje({ dados }: { dados: Dados; aoAtualizar?: () => void | Promise<void> }) {
  const [periodo, setPeriodo] = useState<Periodo>("hoje");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const inicioHoje = inicioDoDia(new Date());
  const inicio = periodo === "hoje" ? inicioHoje : inicioDaSemana(inicioHoje);
  const fim = somarDias(inicio, periodo === "hoje" ? 1 : 7);
  const doFiltro = (t: Tarefa) =>
    filtro === "todos" || (filtro === "proprietario" ? t.origem === "proprietario" || t.origem === "angariacao" : t.origem === filtro);
  const abertas = dados.tarefas.filter((t) => !t.feita && t.no_calendario !== false && t.inicio && doFiltro(t));
  const entre = (t: Tarefa, a: Date, b: Date) => new Date(t.inicio!) >= a && new Date(t.inicio!) < b;
  const porHora = (a: Tarefa, b: Tarefa) => a.inicio!.localeCompare(b.inicio!);
  const marcacoes = abertas.filter((t) => t.tipo === "evento" && entre(t, inicio, fim)).sort(porHora);

  const seletor = (
    <div className="flex rounded-[11px] border border-azul/20 bg-black/5 p-[3px] text-sm font-medium">
      {([["hoje", "Hoje"], ["semana", "Semana"]] as const).map(([v, r]) => (
        <button
          key={v}
          type="button"
          onClick={() => setPeriodo(v)}
          aria-pressed={periodo === v}
          className={`rounded-[9px] px-3.5 py-1.5 ${periodo === v ? "bg-white font-semibold text-tinta shadow-sm" : "text-secundario"}`}
        >
          {r}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <Cartao titulo="Agenda" icone={<IconeAgenda />} acao={seletor}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FILTROS.map(([f, r]) => (
              <button
                key={f}
                type="button"
                onClick={() => setFiltro(f)}
                aria-pressed={filtro === f}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${filtro === f ? "border-azul bg-black/10 text-tinta" : "border-black/10 text-secundario"}`}
              >
                {r}
              </button>
            ))}
          </div>
          <Link href="/calendario" className="text-sm font-medium text-secundario">
            Abrir calendário
          </Link>
        </div>
      </Cartao>

      <Cartao titulo={`${periodo === "hoje" ? "Marcações de hoje" : "Marcações da semana"}${marcacoes.length ? ` (${marcacoes.length})` : ""}`} icone={<IconeAgenda />}>
        {marcacoes.length === 0 ? (
          <p className="py-1 text-sm text-secundario">Nenhuma visita ou reunião marcada {periodo === "hoje" ? "para hoje" : "para esta semana"}.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {marcacoes.map((t) => (
              <li key={t.id}>
                <Link href="/calendario" className="flex items-baseline gap-3 py-2.5 text-[0.9375rem] text-tinta">
                  <span className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#158a48]">
                    {periodo === "semana" ? `${formatarDia(new Date(t.inicio!))} ` : ""}
                    {formatarHora(t.inicio!)}
                  </span>
                  <span className="min-w-0 truncate font-medium">{t.titulo}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

    </>
  );
}
