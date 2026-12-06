import ContornoVetorial from "@/components/ContornoVetorial";

// Cartão do Dashboard: cabeçalho próprio (ícone, título e, à direita, uma ação) separado do corpo por uma linha.
// "plano" tira a superfície (para blocos que vivam dentro de outro cartão).
export default function Cartao({
  titulo,
  acao,
  icone,
  tom = "azul",
  plano = false,
  className = "",
  children,
}: {
  titulo: string;
  acao?: React.ReactNode;
  icone?: React.ReactNode;
  tom?: "azul" | "ambar";
  plano?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  if (plano) {
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-tinta">{titulo}</h2>
          {acao}
        </div>
        {children}
      </section>
    );
  }
  return (
    <section className={`cartao-dashboard cartao-vidro ${className} min-w-0 overflow-hidden rounded-[20px] border border-linha bg-white shadow-[0_2px_14px_rgba(20,50,100,0.06)]`}>
      <header className="flex items-center gap-3 border-b border-linha px-4 py-3.5 sm:px-5">
        {icone && (
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white shadow-[0_6px_18px_-4px_rgba(10,132,255,0.7)] bg-gradient-to-br ${
              tom === "ambar" ? "from-[rgb(var(--c-ambar-texto))] to-[rgb(var(--c-ambar))] shadow-[0_6px_18px_-4px_rgba(255,179,64,0.7)]" : "from-[rgb(var(--c-azul-escuro))] to-[rgb(var(--c-azul))]"
            }`}
          >
            {icone}
          </span>
        )}
        <h2 className="min-w-0 flex-1 text-lg font-bold text-tinta">{titulo}</h2>
        {acao}
      </header>
      <div className="space-y-3 p-4 sm:p-5">{children}</div>
      <ContornoVetorial />
    </section>
  );
}
