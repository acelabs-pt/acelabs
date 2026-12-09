import Link from "next/link";
import { exigirSocio } from "@/lib/sessao";
import { lerConsumos, lerRegistos } from "@/lib/consumos-anthropic";
import { dolares } from "@/lib/consumos";
import { hojeLisboa } from "@/lib/texto";
import { acessosConfigurados, lerUsoCockpit } from "@/lib/cockpitAcessos";
import { contarEstados } from "@/lib/uso";

// O início é uma mensagem de boas-vindas ao sócio que entrou, mais os avisos: créditos da API a acabar e agentes parados no Cockpit.
export default async function Inicio() {
  const { s, socio } = await exigirSocio();
  const registos = await lerRegistos(s);
  const [c, uso] = await Promise.all([
    registos?.some((r) => r.tipo === "saldo") ? lerConsumos(registos, hojeLisboa()) : null,
    acessosConfigurados() ? lerUsoCockpit() : null,
  ]);
  const parados = uso?.dados ? contarEstados(uso.dados.empresas, hojeLisboa()).parado : 0;
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6">
      <h1 className="text-center text-4xl font-bold tracking-tight text-tinta">Bem-vindo, {socio.nome}.</h1>
      {c?.baixo && c.saldo !== null && (
        <Link href="/consumos" className="rounded-2xl bg-ambar-fundo px-5 py-3 text-center text-base font-semibold text-ambar-texto">
          Créditos da API a acabar: restam cerca de {dolares(c.saldo)}. Ver consumos
        </Link>
      )}
      {parados > 0 && (
        <Link href="/uso?estado=parado" className="rounded-2xl bg-ambar-fundo px-5 py-3 text-center text-base font-semibold text-ambar-texto">
          {parados === 1 ? "1 agente parado" : `${parados} agentes parados`} no Cockpit há mais de 14 dias. Ver uso
        </Link>
      )}
    </div>
  );
}
