import Link from "next/link";
import { ICONE_COMPRADORES, ICONE_PROPRIETARIOS } from "@/components/crm/IconesCrm";

const CARTOES = [
  {
    href: "/crm/compradores",
    titulo: "Compradores",
    texto: "Quem procura casa",
    icone: ICONE_COMPRADORES,
  },
  {
    href: "/crm/proprietarios",
    titulo: "Proprietários",
    texto: "Quem vende casa",
    icone: ICONE_PROPRIETARIOS,
  },
];

// Entrada do CRM: dois cartões grandes, compradores à esquerda e proprietários à direita.
export default function Page() {
  return (
    <div className="grid min-h-[calc(100dvh-var(--topo)-15.5rem)] grid-cols-2 gap-4 py-4 md:min-h-[55vh] md:gap-6 md:py-6">
      {CARTOES.map((c) => (
        <Link
          key={c.href}
          href={c.href}
          className="quadro-glossy cartao-vidro flex flex-col items-center justify-center gap-4 rounded-3xl px-3 py-10 text-center transition-transform active:scale-[0.98] md:py-16"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-14 w-14 text-azul md:h-20 md:w-20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {c.icone}
          </svg>
          <span>
            <span className="block text-lg font-semibold text-tinta md:text-2xl">{c.titulo}</span>
            <span className="mt-1 block text-xs text-secundario md:text-sm">{c.texto}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
