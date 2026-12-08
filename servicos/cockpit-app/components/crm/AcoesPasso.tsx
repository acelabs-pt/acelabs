"use client";

import { useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";
import { isoParaLocal, localParaISO } from "@/lib/datas";
import { moverTarefaPara } from "@/lib/tarefas";
import type { Tarefa } from "@/lib/types";

// Botões de cada passo em "Próximos passos" (fichas do comprador e do proprietário): editar (nome, dia e hora) e eliminar.
// O formulário de edição abre por baixo do passo; ao guardar ou eliminar chama aoMudar para a ficha recarregar.
export function BotoesPasso({ titulo, onEditar, onEliminar }: { titulo: string; onEditar: () => void; onEliminar: () => void }) {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-0.5">
      <button type="button" onClick={onEditar} aria-label={`Editar "${titulo}"`} title="Editar" className="rounded-lg p-1.5 text-secundario hover:bg-black/5">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
      <button type="button" onClick={onEliminar} aria-label={`Eliminar "${titulo}"`} title="Eliminar" className="rounded-lg p-1.5 text-secundario hover:bg-black/5 hover:text-red-600">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M19 6l-1 14H6L5 6" />
        </svg>
      </button>
    </span>
  );
}

export async function eliminarPasso(t: Pick<Tarefa, "id" | "titulo">): Promise<boolean> {
  if (!window.confirm(`Eliminar "${t.titulo}"?`)) return false;
  await sbBrowser().from("tarefas").delete().eq("id", t.id);
  return true;
}

export function EditarPasso({ t, onFechar, aoMudar }: { t: Tarefa; onFechar: () => void; aoMudar: (erro: string | null) => void }) {
  const [titulo, setTitulo] = useState(t.titulo);
  const [quando, setQuando] = useState(t.inicio ? isoParaLocal(t.inicio) : "");
  const [aGuardar, setAGuardar] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) return;
    setAGuardar(true);
    let erro: string | null = null;
    if (titulo.trim() !== t.titulo) {
      const { error } = await sbBrowser().from("tarefas").update({ titulo: titulo.trim() }).eq("id", t.id);
      if (error) erro = "Não foi possível mudar o nome.";
    }
    if (!erro && quando && quando !== (t.inicio ? isoParaLocal(t.inicio) : "")) {
      erro = await moverTarefaPara(t, new Date(localParaISO(quando)));
    }
    setAGuardar(false);
    onFechar();
    aoMudar(erro);
  }

  return (
    <form onSubmit={guardar} className="ml-6 mt-2 space-y-2">
      <label className="sr-only" htmlFor={`passo-titulo-${t.id}`}>Nome do passo</label>
      <input
        id={`passo-titulo-${t.id}`}
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        className="w-full rounded-xl border border-linha bg-white px-3 py-2 text-base text-tinta"
      />
      <label className="sr-only" htmlFor={`passo-quando-${t.id}`}>Dia e hora</label>
      <input
        id={`passo-quando-${t.id}`}
        type="datetime-local"
        value={quando}
        onChange={(e) => setQuando(e.target.value)}
        className="w-full rounded-xl border border-linha bg-white px-3 py-2 text-base text-tinta"
      />
      <div className="flex gap-2">
        <button type="submit" disabled={aGuardar || !titulo.trim()} className="flex-1 rounded-xl bg-azul py-2 text-sm font-semibold text-white disabled:opacity-50">
          Guardar
        </button>
        <button type="button" onClick={onFechar} className="flex-1 rounded-xl bg-black/5 py-2 text-sm font-medium text-tinta">
          Cancelar
        </button>
      </div>
    </form>
  );
}
