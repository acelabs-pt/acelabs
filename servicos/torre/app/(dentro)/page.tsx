import { exigirSocio } from "@/lib/sessao";

// O início é só uma mensagem de boas-vindas ao sócio que entrou.
export default async function Inicio() {
  const { socio } = await exigirSocio();
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <h1 className="text-center text-4xl font-bold tracking-tight text-tinta">Bem-vindo, {socio.nome}.</h1>
    </div>
  );
}
