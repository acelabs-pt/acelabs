"use client";

import { useState, useTransition } from "react";
import { juntarTesters } from "@/app/acoes-comercial";
import { useAviso } from "./Avisos";

/** Põe no funil os testers do Cockpit que ainda lá não estão (a conversão dos testers é a primeira receita). */
export default function JuntarTesters({ n }: { n: number }) {
  const [aCorrer, comecar] = useTransition();
  const [erro, setErro] = useState("");
  const aviso = useAviso();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={aCorrer}
        onClick={() =>
          comecar(async () => {
            const r = await juntarTesters();
            if (r.erro) setErro(r.erro);
            else aviso(r.n ? `${r.n} ${r.n === 1 ? "tester entrou" : "testers entraram"} no funil.` : "Os testers já estavam todos no funil.");
          })
        }
        className="inline-flex min-h-[44px] items-center rounded-full border border-linha bg-white px-5 text-base font-semibold text-tinta hover:bg-black/5 disabled:opacity-60"
      >
        {aCorrer ? "A juntar..." : `Juntar ${n} ${n === 1 ? "tester" : "testers"} ao funil`}
      </button>
      {erro && <p role="alert" className="text-sm text-ambar-texto">{erro}</p>}
    </div>
  );
}
