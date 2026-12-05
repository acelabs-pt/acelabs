// Ícones do plano de comercialização, desenhados a partir do Lucide (licença ISC), sem acrescentar a biblioteca.
type P = { tamanho?: number; className?: string; traco?: number };

const svg = (p: P, filhos: React.ReactNode, base = 16) => (
  <svg
    width={p.tamanho ?? base}
    height={p.tamanho ?? base}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={p.traco ?? 2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={p.className}
    aria-hidden="true"
  >
    {filhos}
  </svg>
);

export const IconeCalendarioDias = (p: P) =>
  svg(
    p,
    <>
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M3 10h18" />
      <path d="M8 14h.01" />
      <path d="M12 14h.01" />
      <path d="M16 14h.01" />
      <path d="M8 18h.01" />
      <path d="M12 18h.01" />
      <path d="M16 18h.01" />
    </>
  );

export const IconeCasa = (p: P) =>
  svg(
    p,
    <>
      <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
      <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </>
  );

export const IconeDocumento = (p: P) =>
  svg(
    p,
    <>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </>
  );

export const IconeRota = (p: P) =>
  svg(
    p,
    <>
      <circle cx="6" cy="19" r="3" />
      <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
      <circle cx="18" cy="5" r="3" />
    </>,
    20
  );

export const IconeEtiqueta = (p: P) =>
  svg(
    p,
    <>
      <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
      <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
    </>,
    20
  );

export const IconeVisto = (p: P) => svg(p, <path d="M20 6 9 17l-5-5" />);

export const IconeExclamacao = (p: P) =>
  svg(
    p,
    <>
      <path d="M12 6v8" />
      <path d="M12 18h.01" />
    </>
  );

export const IconeBandeira = (p: P) =>
  svg(
    p,
    <>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" x2="4" y1="22" y2="15" />
    </>
  );

export const IconeMover = (p: P) =>
  svg(
    p,
    <>
      <path d="M12 2v20" />
      <path d="m15 19-3 3-3-3" />
      <path d="m19 9 3 3-3 3" />
      <path d="M2 12h20" />
      <path d="m5 9-3 3 3 3" />
      <path d="m9 5 3-3 3 3" />
    </>
  );

export const IconeRelogio = (p: P) =>
  svg(
    p,
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </>
  );
