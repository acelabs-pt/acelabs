"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Mesmas 4 áreas do desenho da app. Em telemóvel é uma barra fixa em baixo,
// com ícone + texto sempre visível; em ecrã largo passa a barra lateral.
const ITENS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: (
      <>
        <rect x="3" y="3" width="7" height="9" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="16" width="7" height="5" rx="1" />
      </>
    ),
  },
  {
    href: "/crm",
    label: "CRM",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
      </>
    ),
  },
  {
    href: "/angariacoes",
    label: "Angariações",
    icon: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="1" />
        <path d="M9 21v-4h6v4" />
        <path d="M8 7h2M14 7h2M8 11h2M14 11h2" />
      </>
    ),
  },
  {
    href: "/calendario",
    label: "Calendário",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </>
    ),
  },
  {
    href: "/conta",
    label: "Conta",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="10" r="3" />
        <path d="M6.5 18.5c1.2-2.2 3.2-3.2 5.5-3.2s4.3 1 5.5 3.2" />
      </>
    ),
  },
] as const;

export default function Nav() {
  const pathname = usePathname();

  return (
    <nav className="print:hidden fixed inset-x-0 bottom-0 z-10 flex border-t border-linha bg-white pb-[var(--fundo)] md:inset-y-0 md:right-auto md:w-56 md:flex-col md:gap-1 md:border-r md:border-t-0 md:p-3">
      <p className="hidden px-3 pb-5 pt-3 text-xl font-bold tracking-tight text-tinta md:block">
        Cockpit<span className="text-azul">.</span>
      </p>
      {ITENS.map((item) => {
        const ativo = pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-1 flex-col items-center gap-1 rounded-2xl py-3 text-[0.6875rem] font-medium md:flex-none md:flex-row md:gap-3 md:px-3 md:py-2.5 md:text-sm ${
              ativo ? "text-tinta" : "text-secundario hover:bg-black/5"
            }`}
          >
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl md:h-8 md:w-8 ${
                ativo ? "bg-gradient-to-br from-[rgb(var(--c-azul-escuro))] to-[rgb(var(--c-azul))] text-white shadow-[0_6px_16px_-4px_rgba(10,132,255,0.65)]" : ""
              }`}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {item.icon}
              </svg>
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
