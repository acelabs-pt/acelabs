"use client";

import { useState } from "react";
import Link from "next/link";
import Cartao from "@/components/dashboard/Cartao";
import { IconeAgenda, IconeClientes } from "@/components/dashboard/Icones";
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

// Quantas tarefas de hoje ficam à vista; as outras abrem-se no calendário.
const TAREFAS_A_VISTA = 2;

// Três cartões (decisão do Miguel, 2026-12-01): "Agenda" só com os filtros, Hoje/Semana e "Abrir calendário";
// "Marcações" (visitas e reuniões do período) e "Tarefas de hoje". Os Seguimentos saíram do Dashboard.
// Tudo vem das tarefas do Calendário. "Todos" inclui também metas, angariações e tarefas criadas à mão.
export default function Hoje({ dados }: { dados: Dados; aoAtualizar?: () => void | Promise<void> }) {
  const [periodo, setPeriodo] = useState<Periodo>("hoje");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const inicioHoje = inicioDoDia(new Date());
  const amanha = somarDias(inicioHoje, 1);
  const inicio = periodo === "hoje" ? inicioHoje : inicioDaSemana(inicioHoje);
  const fim = somarDias(inicio, periodo === "hoje" ? 1 : 7);
  const doFiltro = (t: Tarefa) =>
    filtro === "todos" || (filtro === "proprietario" ? t.origem === "proprietario" || t.origem === "angariacao" : t.origem === filtro);
  const abertas = dados.tarefas.filter((t) => !t.feita && t.no_calendario !== false && t.inicio && doFiltro(t));
  const entre = (t: Tarefa, a: Date, b: Date) => new Date(t.inicio!) >= a && new Date(t.inicio!) < b;
  const porHora = (a: Tarefa, b: Tarefa) => a.inicio!.localeCompare(b.inicio!);
  const marcacoes = abertas.filter((t) => t.tipo === "evento" && entre(t, inicio, fim)).sort(porHora);
  const tarefasHoje = abertas.filter((t) => t.tipo !== "evento" && entre(t, inicioHoje, amanha)).sort(porHora);
  // à meia-noite sem hora de fim é "dia inteiro": não mostra 00:00
  const hora = (t: Tarefa) => {
    const d = new Date(t.inicio!);
    return d.getHours() === 0 && d.getMinutes() === 0 && !t.fim ? "" : formatarHora(t.inicio!);
  };

  const seletor = (
    <div className="flex rounded-[11px] bg-azul-suave p-[3px] text-sm font-medium">
      {([["hoje", "Hoje"], ["semana", "Semana"]] as const).map(([v, r]) => (
        <button
          key={v}
          type="button"
          onClick={() => setPeriodo(v)}
          aria-pressed={periodo === v}
          className={`rounded-[9px] px-3.5 py-1.5 ${periodo === v ? "bg-white font-semibold text-tinta shadow-sm" : "text-azul-escuro"}`}
        >
          {r}
        </button>
      ))}
    </div>
  );

  const seta = (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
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
                className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${filtro === f ? "border-azul bg-azul text-white" : "border-azul/30 bg-white text-azul-escuro"}`}
              >
                {r}
              </button>
            ))}
          </div>
          <Link href="/calendario" className="text-sm font-medium text-azul">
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

      <Cartao
        titulo={`Tarefas de hoje${tarefasHoje.length ? ` (${tarefasHoje.length})` : ""}`}
        icone={<IconeClientes />}
        acao={
          <Link href="/calendario?vista=dia" aria-label="Abrir as tarefas de hoje no calendário" className="flex items-center gap-1 text-sm font-medium text-azul">
            {tarefasHoje.length > TAREFAS_A_VISTA ? `Ver todas` : "Calendário"}
            {seta}
          </Link>
        }
      >
        {tarefasHoje.length === 0 ? (
          <p className="py-1 text-sm text-secundario">Nenhuma tarefa para hoje.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {tarefasHoje.slice(0, TAREFAS_A_VISTA).map((t) => (
              <li key={t.id}>
                <Link href="/calendario?vista=dia" className="flex items-baseline gap-3 py-2.5 text-[0.9375rem] text-tinta">
                  {hora(t) && <span className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-azul">{hora(t)}</span>}
                  <span className="min-w-0 truncate font-medium">{t.titulo}</span>
                </Link>
              </li>
            ))}
            {tarefasHoje.length > TAREFAS_A_VISTA && (
              <li>
                <Link href="/calendario?vista=dia" className="flex items-center justify-between py-2.5 text-sm font-medium text-azul">
                  Mais {tarefasHoje.length - TAREFAS_A_VISTA} no calendário
                  {seta}
                </Link>
              </li>
            )}
          </ul>
        )}
      </Cartao>
    </>
  );
}
