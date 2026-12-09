import Link from "next/link";
import { exigirSocio } from "@/lib/sessao";
import { lerConsumos, lerRegistos } from "@/lib/consumos-anthropic";
import { dolares } from "@/lib/consumos";
import { hojeLisboa } from "@/lib/texto";

// O início é uma mensagem de boas-vindas ao sócio que entrou, mais o aviso quando os créditos da API estão a acabar.
export default async function Inicio() {
  const { s, socio } = await exigirSocio();
  const registos = await lerRegistos(s);
  const c = registos?.some((r) => r.tipo === "saldo") ? await lerConsumos(registos, hojeLisboa()) : null;
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6">
      <h1 className="text-center text-4xl font-bold tracking-tight text-tinta">Bem-vindo, {socio.nome}.</h1>
      {c?.baixo && c.saldo !== null && (
        <Link href="/consumos" className="rounded-2xl bg-ambar-fundo px-5 py-3 text-center text-base font-semibold text-ambar-texto">
          Créditos da API a acabar: restam cerca de {dolares(c.saldo)}. Ver consumos
        </Link>
      )}
    </div>
  );
}
