// Página onde o browser do telemóvel acaba depois de autorizar o Google (a função google-calendar redireciona para aqui).
// É pública: no browser não há sessão do Cockpit, e a ligação já ficou guardada pela função. Só diz à pessoa para voltar à app.
export const dynamic = "force-static";

export default async function GoogleLigado({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const bem = r !== "erro";
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <div className={`flex h-16 w-16 items-center justify-center rounded-full text-3xl text-white ${bem ? "bg-verde" : "bg-red-600"}`}>{bem ? "✓" : "!"}</div>
      <h1 className="text-2xl font-bold text-tinta">{bem ? "Google Calendar ligado" : "Não ficou ligado"}</h1>
      <p className="text-base text-secundario">
        {bem
          ? "Já está feito. Volta à app do Cockpit (nas apps recentes ou no ícone): vais ver as opções do Google Calendar em Conta."
          : "Tenta outra vez na app do Cockpit, em Conta, e aceita o acesso ao calendário."}
      </p>
      <a href="/conta" className="text-base font-semibold text-azul">Estou no browser: abrir a Conta</a>
    </main>
  );
}
