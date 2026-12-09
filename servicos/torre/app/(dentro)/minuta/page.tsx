import { readFile } from "node:fs/promises";
import path from "node:path";
import { exigirSocio } from "@/lib/sessao";
import { Titulo } from "@/components/ui";
import GeradorContrato from "@/components/GeradorContrato";

// Contrato de subscrição do Cockpit (implementação 350 EUR + subscrição por plano, por consultor, mais IVA), gerado por cliente.
// O texto está em content/minuta-contrato-cockpit.md, com os campos do cliente como {{campo}}; os clientes da lista vêm
// das entidades do tipo cliente (nome, NIF e email preenchem-se sozinhos).
export default async function Minuta() {
  const { s } = await exigirSocio();
  const modelo = await readFile(path.join(process.cwd(), "content", "minuta-contrato-cockpit.md"), "utf8");
  const { data } = await s.from("entidades").select("id, nome, nif, email, tipo").in("tipo", ["cliente", "ambos"]).order("nome");
  const clientes = (data ?? []).map(({ id, nome, nif, email }) => ({ id, nome, nif, email }));
  const hoje = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Lisbon" }).format(new Date());

  return (
    <>
      <Titulo
        titulo="Contrato do Cockpit"
        texto="Contrato de subscrição com os planos e o programa de referências da proposta comercial. Escolhe o cliente e o plano, completa os campos e imprime ou guarda em PDF."
      />
      <GeradorContrato modelo={modelo} clientes={clientes} hoje={hoje} />
    </>
  );
}
