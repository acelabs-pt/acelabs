"use client";

import { useEffect, useRef, useState } from "react";
import { sbBrowser } from "@/lib/supabase-browser";

/**
 * Notas do contacto sempre à vista no topo da ficha (comprador e proprietário), editáveis ali mesmo.
 * São as mesmas "Observações" do formulário de edição (contactos.observacoes): o que não se pode esquecer do cliente.
 */
export default function NotasContacto({ contactoId, texto, onGuardado }: { contactoId: string; texto: string | null; onGuardado: () => void | Promise<void> }) {
  const [editar, setEditar] = useState(false);
  const [valor, setValor] = useState(texto ?? "");
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editar) setValor(texto ?? "");
  }, [texto, editar]);

  useEffect(() => {
    if (!editar || !campo.current) return;
    const el = campo.current;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length); // cursor no fim, para acrescentar
  }, [editar]);

  async function guardar() {
    setAGuardar(true);
    setErro(false);
    const limpo = valor.trim();
    const { error } = await sbBrowser().from("contactos").update({ observacoes: limpo || null }).eq("id", contactoId);
    setAGuardar(false);
    if (error) return setErro(true);
    setEditar(false);
    await onGuardado();
  }

  const tem = Boolean(texto?.trim());

  return (
    <div className={`rounded-2xl px-4 py-3 ${tem || editar ? "bg-ambar-fundo" : "bg-black/5"}`}>
      <div className="flex items-center justify-between gap-3">
        <h4 className={`text-xs font-semibold ${tem || editar ? "text-ambar-texto" : "text-secundario"}`}>Notas</h4>
        {!editar && (
          <button type="button" onClick={() => setEditar(true)} aria-label={tem ? "Editar notas" : "Adicionar nota"} className="text-xs font-semibold text-azul">
            {tem ? "Editar" : "Adicionar nota"}
          </button>
        )}
      </div>
      {editar ? (
        <div className="mt-2 space-y-2">
          <textarea
            ref={campo}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            rows={Math.min(8, Math.max(3, valor.split("\n").length + 1))}
            placeholder="O que não te podes esquecer deste cliente (ex.: quer ficar perto da escola dos filhos)."
            aria-label="Notas"
            className="block w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-base text-tinta"
          />
          {erro && <p className="text-sm text-red-700">Não foi possível guardar. Tenta outra vez.</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditar(false)} className="flex-1 rounded-xl bg-black/5 py-2.5 text-sm font-medium text-tinta">
              Cancelar
            </button>
            <button type="button" onClick={guardar} disabled={aGuardar} className="flex-1 rounded-xl bg-azul py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {aGuardar ? "A guardar..." : "Guardar"}
            </button>
          </div>
        </div>
      ) : tem ? (
        <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-tinta">{texto}</p>
      ) : (
        <p className="mt-1 text-sm text-secundario">Sem notas.</p>
      )}
    </div>
  );
}
