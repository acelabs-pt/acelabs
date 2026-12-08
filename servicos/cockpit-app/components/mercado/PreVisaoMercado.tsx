"use client";

import { useEffect, useState } from "react";
import { juntarRepetidos, type ImovelMercado } from "@/lib/mercado";
import { anunciosDasZonas, desvios, POUCOS } from "@/lib/mercado-quase";
import type { PerfilComprador, Zona } from "@/lib/oportunidades";
import { sbBrowser } from "@/lib/supabase-browser";

// Enquanto se preenche o comprador: quantos anúncios do mercado servem aqueles critérios, e o que fazer se forem poucos.
// É uma conta feita no telemóvel, sem IA.
const contar = (lista: ImovelMercado[]) => juntarRepetidos(lista.map((i) => ({ imoveis_mercado: i }))).length;
const plural = (n: number) => (n === 1 ? "1 anúncio" : `${n} anúncios`);

export default function PreVisaoMercado({ perfil, zonas, aoAlargar }: { perfil: PerfilComprador; zonas: Zona[]; aoAlargar: () => void }) {
  const [mercado, setMercado] = useState<{ chave: string; lista: ImovelMercado[] } | null>(null);
  const chave = [...new Set(zonas.map((z) => `${z.distrito}|${z.concelho ?? ""}`))].sort().join(";");

  useEffect(() => {
    if (!chave) return;
    let atual = true;
    const lugares = chave.split(";").map((c) => {
      const [distrito, concelho] = c.split("|");
      return { distrito, concelho: concelho || null, freguesia: null };
    });
    anunciosDasZonas(sbBrowser(), lugares).then((lista) => atual && setMercado({ chave, lista }));
    return () => {
      atual = false;
    };
  }, [chave]);

  if (!chave) return <p className="rounded-xl bg-black/[0.03] px-3 py-2.5 text-sm text-secundario">Escolhe a zona para veres quantos anúncios há no mercado.</p>;
  if (!mercado || mercado.chave !== chave) return <p className="rounded-xl bg-black/[0.03] px-3 py-2.5 text-sm text-secundario">A contar anúncios…</p>;

  const falhas = mercado.lista.map((i) => ({ i, f: desvios(perfil, zonas, i) }));
  const certos = contar(falhas.filter((x) => x.f?.length === 0).map((x) => x.i));
  const quase = contar(falhas.filter((x) => x.f?.length).map((x) => x.i));
  const temFreguesia = zonas.some((z) => z.freguesia);
  const noConcelho = temFreguesia
    ? contar(mercado.lista.filter((i) => desvios(perfil, zonas.map((z) => ({ ...z, freguesia: null })), i)?.length === 0))
    : certos;
  const semValor = !perfil.expectativa_valor && !(perfil.orcamentos ?? []).some((o) => o.valor);

  return (
    <div role="status" className={`space-y-1.5 rounded-xl px-3 py-2.5 text-sm ${certos < POUCOS ? "bg-ambar-fundo text-ambar-texto" : "bg-azul-suave text-azul-escuro"}`}>
      <p className="font-semibold">{certos ? `Há ${plural(certos)} no mercado para estes critérios.` : "Não há anúncios no mercado para estes critérios."}</p>
      {certos < POUCOS && quase > 0 && <p>Há mais {quase} quase certos: a app mostra-os, identificados.</p>}
      {certos < POUCOS && noConcelho > certos && (
        <button type="button" onClick={aoAlargar} className="min-h-[36px] rounded-full bg-white px-3.5 text-sm font-semibold text-tinta">
          Usar o concelho todo ({noConcelho})
        </button>
      )}
      {semValor && certos > 20 && <p>Sem valor máximo entram todos os preços. Indica-o para afinar.</p>}
    </div>
  );
}
