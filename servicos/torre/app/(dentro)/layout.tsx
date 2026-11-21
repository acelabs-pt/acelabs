import Casca from "@/components/Casca";
import EscolherPin from "@/components/EscolherPin";
import { sessaoSocio } from "@/lib/sessao";
import { hojeLisboa } from "@/lib/texto";

export const dynamic = "force-dynamic";

export default async function Dentro({ children }: { children: React.ReactNode }) {
  const { s, socio } = await sessaoSocio();
  // PIN temporário (conta nova ou PIN reposto): primeiro escolhe-se o PIN, e só depois se vê a Torre.
  if (socio.pin_temporario) return <EscolherPin nome={socio.nome} />;
  // Os números do menu: o que está à espera de ti.
  const hoje = hojeLisboa();
  const [rever, soltos, passos] = await Promise.all([
    s.from("faturas").select("id", { count: "exact", head: true }).eq("estado", "rever"),
    s.from("movimentos").select("id", { count: "exact", head: true }).is("categoria_id", null),
    // Leads com o próximo passo para hoje ou atrasado (sem a tabela do Comercial, conta 0).
    s.from("leads").select("id", { count: "exact", head: true }).not("estado", "in", "(ganho,perdido)").lte("proximo_em", hoje),
  ]);
  return (
    <Casca nome={socio.nome} contadores={{ faturas: rever.count ?? 0, movimentos: soltos.count ?? 0, comercial: passos.error ? 0 : passos.count ?? 0 }}>
      {children}
    </Casca>
  );
}
