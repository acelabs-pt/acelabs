import ConteudoShell from "@/components/ConteudoShell";
import Nav from "@/components/Nav";
import AcoesRapidas from "@/components/AcoesRapidas";
import ReportarProblema from "@/components/ReportarProblema";
import SincronizarTema from "@/components/SincronizarTema";
import { ToastProvider } from "@/components/Toast";
import Precarregar from "@/components/Precarregar";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    // Espaço em baixo no telemóvel: a barra de baixo, a barra de gestos e o botão + (o fim da página fica sempre à vista).
    <div className="min-h-screen bg-background pb-[calc(8rem+var(--fundo))] print:bg-white md:pb-0 md:pl-56 print:pb-0 print:pl-0">
      <ToastProvider>
        <ConteudoShell>{children}</ConteudoShell>
      </ToastProvider>
      <SincronizarTema />
      <Nav />
      <AcoesRapidas />
      <ReportarProblema />
      <Precarregar />
    </div>
  );
}
