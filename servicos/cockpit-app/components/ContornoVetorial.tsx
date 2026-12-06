"use client";

import { useEffect, useId, useRef, useState } from "react";

// Paragens do contorno dos cartões: as do anel em CSS que substitui (0.9 / 0.62 / 0.32 / 0.1 / 0), forte à esquerda e nulo
// aos 88%, com +4% de opacidade, que é o que o traço vetorial perde face à borda (medido), para a luminosidade ficar igual.
const PARAGENS_FADE: [number, number][] = [
  [0, 0.94],
  [25, 0.645],
  [50, 0.333],
  [72, 0.104],
  [88, 0],
];

/**
 * Contorno vetorial dos cartões (só no tema escuro): um único path SVG contínuo, desenhado às medidas reais do cartão
 * (lidas com ResizeObserver, por isso nunca estica nem deforma os cantos), traço de 1px centrado a 0.5px da margem para
 * não ser cortado, e um gradiente horizontal que só mexe na opacidade. O raio é o do próprio cartão (border-radius).
 * Substitui o anel em CSS (.cartao-vidro::before) no cartão onde for usado; o CSS esconde esse anel.
 */
export default function ContornoVetorial({ paragens = PARAGENS_FADE, cor = "148, 166, 200" }: { paragens?: [number, number][]; cor?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [m, setM] = useState<{ w: number; h: number; r: number } | null>(null);
  const id = useId().replace(/:/g, "");

  useEffect(() => {
    const pai = ref.current?.parentElement;
    if (!pai) return;
    const medir = () => {
      const r = parseFloat(getComputedStyle(pai).borderTopLeftRadius) || 0;
      setM({ w: pai.offsetWidth, h: pai.offsetHeight, r });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(pai);
    return () => ro.disconnect();
  }, []);

  let d = "";
  if (m && m.w > 2 && m.h > 2) {
    const e = 0.5; // meio traço para dentro: a linha de 1px fica inteira dentro do cartão
    const x0 = e, y0 = e, x1 = m.w - e, y1 = m.h - e;
    const r = Math.max(0, Math.min(m.r - e, (x1 - x0) / 2, (y1 - y0) / 2));
    // um só traço: topo (da direita para a esquerda), canto, lateral esquerda, canto, base, e fecha pela direita (invisível no fade)
    d = `M${x1 - r},${y0}H${x0 + r}A${r},${r} 0 0 0 ${x0},${y0 + r}V${y1 - r}A${r},${r} 0 0 0 ${x0 + r},${y1}H${x1 - r}A${r},${r} 0 0 0 ${x1},${y1 - r}V${y0 + r}A${r},${r} 0 0 0 ${x1 - r},${y0}Z`;
  }

  return (
    <svg ref={ref} aria-hidden="true" className="contorno-svg pointer-events-none absolute inset-0 z-[1] h-full w-full overflow-visible" width={m?.w} height={m?.h}>
      {d && (
        <>
          <defs>
            <linearGradient id={`cv${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={m!.w} y2="0">
              {paragens.map(([p, a]) => (
                <stop key={p} offset={`${p}%`} stopColor={`rgb(${cor})`} stopOpacity={a} />
              ))}
            </linearGradient>
          </defs>
          <path
            d={d}
            fill="none"
            stroke={`url(#cv${id})`}
            strokeWidth={1}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            shapeRendering="geometricPrecision"
          />
        </>
      )}
    </svg>
  );
}
