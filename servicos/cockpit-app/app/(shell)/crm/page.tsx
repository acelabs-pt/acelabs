"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ICONE_COMPRADORES, ICONE_PROPRIETARIOS } from "@/components/crm/IconesCrm";
import { carregarCompradores, carregarProprietarios, type EcraCompradores, type EcraProprietarios } from "@/lib/ecras";
import { lerEcra } from "@/lib/cacheEcra";
import { alertaLaranja } from "@/lib/comprador";
import ContornoVetorial from "@/components/ContornoVetorial";

type Numeros = { ativos: number; followUps: number } | null;

// As mesmas regras das listas (nada de novo):
// compradores ativos = fora de "perdido" e "negócio concluído" (a lista por omissão); follow up pendente = alerta laranja.
function numerosCompradores(r: EcraCompradores): Numeros {
  const ativos = r.compradores.filter((c) => c.estado !== "perdido" && c.estado !== "negocio_concluido");
  return { ativos: ativos.length, followUps: ativos.filter((c) => alertaLaranja(c)).length };
}
// proprietários ativos = em seguimento (nem angariados nem perdidos); follow up pendente = próxima ação em atraso.
function numerosProprietarios(r: EcraProprietarios): Numeros {
  const agora = new Date();
  const ativos = r.props.filter((p) => p.estado !== "angariado" && p.estado !== "perdido");
  return { ativos: ativos.length, followUps: ativos.filter((p) => r.proximas[p.id] && new Date(r.proximas[p.id].inicio) < agora).length };
}

// Entrada do CRM: dois cartões grandes, compradores à esquerda e proprietários à direita, com os contactos ativos e os
// follow ups pendentes de cada lado.
export default function Page() {
  const [comp, setComp] = useState<Numeros>(() => {
    const c = lerEcra<EcraCompradores>("compradores");
    return c ? numerosCompradores(c) : null;
  });
  const [prop, setProp] = useState<Numeros>(() => {
    const p = lerEcra<EcraProprietarios>("proprietarios");
    return p ? numerosProprietarios(p) : null;
  });

  useEffect(() => {
    carregarCompradores().then((r) => typeof r !== "string" && setComp(numerosCompradores(r)));
    carregarProprietarios().then((r) => typeof r !== "string" && setProp(numerosProprietarios(r)));
  }, []);

  return (
    <div className="grid min-h-[calc(100dvh-var(--topo)-15.5rem)] grid-cols-2 gap-4 py-4 md:min-h-[55vh] md:gap-6 md:py-6">
      <CartaoCrm href="/crm/compradores" titulo="Compradores" texto="Quem procura casa" icone={ICONE_COMPRADORES} numeros={comp} />
      <CartaoCrm href="/crm/proprietarios" titulo="Proprietários" texto="Quem vende casa" icone={ICONE_PROPRIETARIOS} numeros={prop} />
    </div>
  );
}

function CartaoCrm({ href, titulo, texto, icone, numeros }: { href: string; titulo: string; texto: string; icone: React.ReactNode; numeros: Numeros }) {
  const fu = numeros?.followUps ?? 0;
  return (
    <Link
      href={href}
      className="quadro-glossy cartao-vidro crm-cartao flex flex-col items-center justify-center gap-4 rounded-3xl px-3 py-8 text-center md:py-14"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-20 w-20 text-azul md:h-28 md:w-28"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {icone}
      </svg>
      <span>
        <span className="block text-[1.75rem] font-bold leading-tight tracking-tight text-tinta md:text-[2.75rem]">{titulo}</span>
        <span className="mt-1 block text-xs text-secundario md:text-sm">{texto}</span>
      </span>
      {/* contactos ativos | follow ups pendentes, separados por uma linha fina */}
      <span className="crm-numeros mt-1 grid w-full max-w-[15rem] grid-cols-2 pt-4">
        <span className="px-1">
          <span className="block text-2xl font-semibold tabular-nums leading-tight text-tinta md:text-3xl">{numeros ? numeros.ativos : "-"}</span>
          <span className="mt-0.5 block text-[0.6875rem] leading-tight text-secundario md:text-xs">contactos ativos</span>
        </span>
        <span className="crm-divisoria-esq px-1">
          <span className="flex items-center justify-center gap-1.5 text-2xl font-semibold tabular-nums leading-tight text-tinta md:text-3xl">
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${numeros && fu > 0 ? "bg-ambar" : "bg-secundario/40"}`} />
            {numeros ? fu : "-"}
          </span>
          <span className="mt-0.5 block text-[0.6875rem] leading-tight text-secundario md:text-xs">{fu === 1 ? "follow-up pendente" : "follow-ups pendentes"}</span>
        </span>
      </span>
      <ContornoVetorial paragens={[[0, 0.6], [100, 0.6]]} />
    </Link>
  );
}
