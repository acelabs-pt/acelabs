import Link from "next/link";
import { ICONE_COMPRADORES, ICONE_PROPRIETARIOS } from "@/components/crm/IconesCrm";
import ContornoVetorial from "@/components/ContornoVetorial";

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
          className="cartao-dashboard cartao-vidro flex items-center gap-3 rounded-2xl border border-linha bg-white px-4 py-3.5 shadow-[0_2px_14px_rgba(20,50,100,0.06)] transition-transform active:scale-[0.98] max-[374px]:flex-col max-[374px]:items-start max-[374px]:gap-2 max-[374px]:px-3.5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[rgb(var(--c-azul-escuro))] to-[rgb(var(--c-azul))] text-white shadow-[0_6px_18px_-4px_rgba(10,132,255,0.7)]">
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
          <ContornoVetorial />
        </Link>
      ))}
    </nav>
  );
}
