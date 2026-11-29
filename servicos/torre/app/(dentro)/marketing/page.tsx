import Link from "next/link";
import { exigirSocio } from "@/lib/sessao";
import { euros } from "@/lib/dinheiro";
import { data, hojeLisboa, mesTitulo } from "@/lib/texto";
import { apagarCustoMarketing, criarCustoMarketing } from "../../acoes";
import { Formulario } from "@/components/Formulario";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import { Cartao, Numero, Titulo, Vazio, campo, rotulo } from "@/components/ui";

type Custo = { id: string; acao: string; data: string; valor_centimos: number };

export default async function Marketing({ searchParams }: { searchParams: { novo?: string } }) {
  const { s } = await exigirSocio();
  const hoje = hojeLisboa();
  const { data: dados, error } = await s.from("marketing_custos").select("id, acao, data, valor_centimos").order("data", { ascending: false });
  const custos = (dados ?? []) as Custo[];

  const total = custos.reduce((x, c) => x + Number(c.valor_centimos), 0);
  const porMes = new Map<string, number>();
  for (const c of custos) porMes.set(c.data.slice(0, 7), (porMes.get(c.data.slice(0, 7)) ?? 0) + Number(c.valor_centimos));
  const meses = [...porMes.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const maximo = Math.max(1, ...meses.map(([, v]) => v));
  const esteMes = porMes.get(hoje.slice(0, 7)) ?? 0;

  return (
    <>
      <Titulo titulo="Marketing" texto="O que gastamos em marketing, por ação e por mês.">
        <Link href="/marketing?novo=1#novo" className="inline-flex min-h-[44px] items-center rounded-full bg-azul px-5 text-base font-semibold text-white hover:bg-azul-escuro">Adicionar custo</Link>
      </Titulo>

      {error ? (
        <Vazio texto="A tabela dos custos de marketing ainda não existe. Corre o ficheiro supabase/migration_marketing.sql no Supabase da Torre." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero legenda="Custo total em marketing" valor={total} nota={`${custos.length} ${custos.length === 1 ? "ação" : "ações"}`} />
            <Numero legenda={`Este mês (${mesTitulo(hoje.slice(0, 7))})`} valor={esteMes} />
          </div>

          {searchParams.novo && (
            <section id="novo" className="scroll-mt-24 rounded-3xl border border-linha bg-white p-5" aria-label="Novo custo">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-tinta">Novo custo de marketing</h2>
                <Link href="/marketing" className="text-sm font-semibold text-secundario hover:text-tinta">Fechar</Link>
              </div>
              <Formulario acao={criarCustoMarketing} botao="Guardar custo">
                <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
                  <div className="sm:col-span-3">
                    <label htmlFor="m-acao" className={rotulo}>Ação de marketing</label>
                    <input id="m-acao" name="acao" required placeholder="Ex.: anúncios no LinkedIn" className={campo} />
                  </div>
                  <div>
                    <label htmlFor="m-valor" className={rotulo}>Custo (€)</label>
                    <input id="m-valor" name="valor" required inputMode="decimal" placeholder="0,00" className={`${campo} numero`} />
                  </div>
                  <div>
                    <label htmlFor="m-data" className={rotulo}>Data</label>
                    <input id="m-data" name="data" type="date" required defaultValue={hoje} className={campo} />
                  </div>
                </div>
              </Formulario>
            </section>
          )}

          <Cartao titulo="Custo por mês">
            {meses.length ? (
              <ul className="space-y-3">
                {meses.map(([m, v]) => (
                  <li key={m}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-base">
                      <span className="text-tinta">{mesTitulo(m)}</span>
                      <span className="numero font-semibold text-tinta">{euros(v)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-black/5">
                      <div className="h-full rounded-full bg-azul" style={{ width: `${Math.max(2, (v / maximo) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Vazio texto="Ainda não há custos. Carrega em Adicionar custo para registar o primeiro." />
            )}
          </Cartao>

          {custos.length > 0 && (
            <Cartao titulo="Ações registadas">
              <ul className="divide-y divide-linha">
                {custos.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-medium text-tinta">{c.acao}</p>
                      <p className="text-sm text-secundario">{data(c.data)}</p>
                    </div>
                    <span className="numero text-base font-semibold text-tinta">{euros(Number(c.valor_centimos))}</span>
                    <form action={apagarCustoMarketing}>
                      <input type="hidden" name="id" value={c.id} />
                      <BotaoConfirmar texto="Apagar" pergunta="Apagar este custo?" />
                    </form>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
        </>
      )}
    </>
  );
}
