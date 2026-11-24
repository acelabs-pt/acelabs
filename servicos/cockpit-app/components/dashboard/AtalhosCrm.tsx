import Link from "next/link";
import { ICONE_COMPRADORES, ICONE_PROPRIETARIOS } from "@/components/crm/IconesCrm";

const ATALHOS = [
  { href: "/crm/compradores", titulo: "Compradores", icone: ICONE_COMPRADORES },
  { href: "/crm/proprietarios", titulo: "Proprietários", icone: ICONE_PROPRIETARIOS },
];

// Em ecrãs estreitos (iPhone SE) o ícone passa para cima do nome, para "Proprietários" caber inteiro.
// Um toque do Dashboard até à lista de compradores ou de proprietários (sem passar pelo CRM).
export default function AtalhosCrm() {
  return (
    <nav aria-label="Atalhos do CRM" className="grid grid-cols-2 gap-3">
      {ATALHOS.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className="quadro-glossy flex items-center gap-3 rounded-2xl px-4 py-3.5 transition-transform active:scale-[0.98] max-[374px]:flex-col max-[374px]:items-start max-[374px]:gap-2 max-[374px]:px-3.5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-azul/10 text-azul">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {a.icone}
            </svg>
          </span>
          <span className="min-w-0 truncate text-[15px] font-semibold text-tinta">{a.titulo}</span>
        </Link>
      ))}
    </nav>
  );
}
