import { exigirSocio } from "@/lib/sessao";
import { Titulo } from "@/components/ui";
import Simulador from "./Simulador";

export default async function Comercial() {
  await exigirSocio();
  return (
    <>
      <Titulo titulo="Comercial" texto="Simulador da subscrição mensal: quanto se fatura num ano para um número de consultores." />
      <Simulador />
    </>
  );
}
