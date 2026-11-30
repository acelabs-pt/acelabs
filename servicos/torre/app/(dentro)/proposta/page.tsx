import { exigirSocio } from "@/lib/sessao";
import { Titulo, Vazio } from "@/components/ui";

export default async function Proposta() {
  await exigirSocio();
  return (
    <>
      <Titulo titulo="Proposta comercial" texto="A apresentação do Cockpit para enviar aos clientes." />
      <Vazio texto="O HTML da apresentação do Cockpit ainda não está aqui. Quando o tiveres, diz-me e ponho-o nesta página." />
    </>
  );
}
