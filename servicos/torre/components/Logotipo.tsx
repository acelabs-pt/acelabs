// Marca da Torre: uma torre de controlo (antena, cabine envidraçada, varanda e fuste) em branco sobre o azul da marca.
// O mesmo desenho está em public/icones/torre.svg e nos PNG de public/icones.

/** Só o desenho da torre, num quadrado azul arredondado. */
export function MarcaTorre({ tamanho = 28, className = "" }: { tamanho?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={tamanho} height={tamanho} className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0071e3" />
      <g fill="#fff">
        {/* antena */}
        <rect x="15.4" y="3.6" width="1.2" height="4" rx="0.6" />
        <circle cx="16" cy="3.8" r="1.1" />
        {/* telhado */}
        <rect x="10" y="7.6" width="12" height="1.9" rx="0.95" />
        {/* cabine envidraçada, mais larga em cima */}
        <path d="M10.4 10.2H21.6L20.2 15.2H11.8Z" />
        {/* varanda */}
        <rect x="10.6" y="15.6" width="10.8" height="1.6" rx="0.8" />
        {/* fuste */}
        <path d="M14.1 17.6H17.9L18.7 25.4H13.3Z" />
        {/* base */}
        <rect x="9.5" y="25.3" width="13" height="2.2" rx="1.1" />
      </g>
      {/* vidros da cabine */}
      <path d="M11.7 11.5H20.3L19.6 13.9H12.4Z" fill="#0071e3" />
      <rect x="14.6" y="11.3" width="0.8" height="2.8" fill="#fff" />
      <rect x="16.6" y="11.3" width="0.8" height="2.8" fill="#fff" />
    </svg>
  );
}

/** Torre + "Torre." ao lado. `classeTexto` permite esconder o nome (menu só com ícones). */
export function Logotipo({ tamanho = 28, classeTexto = "", className = "text-xl" }: { tamanho?: number; classeTexto?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight text-tinta ${className}`}>
      <MarcaTorre tamanho={tamanho} />
      <span className={classeTexto}>
        Torre<span className="text-azul">.</span>
      </span>
    </span>
  );
}
