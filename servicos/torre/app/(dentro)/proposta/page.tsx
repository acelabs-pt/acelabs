import { exigirSocio } from "@/lib/sessao";
import { Cartao, Titulo, botaoPrimario } from "@/components/ui";

export default async function Proposta() {
  await exigirSocio();
  return (
    <>
      <Titulo titulo="Proposta comercial" texto="A apresentação do Cockpit para mostrar aos clientes." />
      <Cartao titulo="Cockpit: apresentação comercial">
        <p className="mb-4 text-base text-secundario">20 ecrãs, em ecrã inteiro. Setas ou espaço para avançar; a tecla N mostra as notas de quem apresenta.</p>
        <a href="/proposta/apresentacao" target="_blank" rel="noopener" className={botaoPrimario}>Abrir a apresentação</a>
      </Cartao>
    </>
  );
}
