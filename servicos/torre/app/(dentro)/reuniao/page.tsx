import { exigirSocio } from "@/lib/sessao";
import { data as formatarData, hojeLisboa } from "@/lib/texto";
import { alternarPasso, apagarPasso, criarPasso, editarPasso, guardarReuniao } from "../../acoes";
import { Formulario } from "@/components/Formulario";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import { Cartao, Etiqueta, Numero, Titulo, Vazio, campo, rotulo } from "@/components/ui";

type Passo = { id: string; texto: string; feito: boolean; responsavel: string | null };

function Responsavel({ id, valor }: { id: string; valor?: string | null }) {
  return (
    <div>
      <label htmlFor={id} className={rotulo}>Responsável</label>
      <select id={id} name="responsavel" defaultValue={valor ?? ""} className={campo}>
        <option value="">Sem responsável</option>
        <option value="Miguel">Miguel</option>
        <option value="Pedro">Pedro</option>
        <option value="Os dois">Os dois</option>
      </select>
    </div>
  );
}

const dias = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86400000);

export default async function Reuniao() {
  const { s } = await exigirSocio();
  const hoje = hojeLisboa();
  const [r1, r2] = await Promise.all([
    s.from("reuniao").select("data, hora").eq("chave", "proxima").maybeSingle(),
    s.from("proximos_passos").select("id, texto, feito, responsavel").order("feito").order("criado_em"),
  ]);
  const erro = r1.error ?? r2.error;
  const reuniao = r1.data as { data: string | null; hora: string | null } | null;
  const passos = (r2.data ?? []) as Passo[];
  const feitos = passos.filter((p) => p.feito).length;

  let quando = "Sem data marcada";
  let nota: string | undefined;
  if (reuniao?.data) {
    const d = dias(hoje, reuniao.data);
    quando = formatarData(reuniao.data) + (reuniao.hora ? `, ${reuniao.hora}` : "");
    nota = d === 0 ? "É hoje" : d === 1 ? "É amanhã" : d > 1 ? `Daqui a ${d} dias` : "Já passou: marca a seguinte";
  }

  return (
    <>
      <Titulo titulo="Próxima reunião" texto="Os pontos a tratar até à próxima reunião e quem é responsável por cada um." />
      {erro ? (
        <Vazio texto="As tabelas da reunião ainda não existem. Corre o ficheiro supabase/migration_reuniao.sql no Supabase da Torre." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero legenda="Próxima reunião" valor={quando} nota={nota} />
            <Numero legenda="Pontos por tratar" valor={String(passos.length - feitos)} nota={`${feitos} de ${passos.length} feitos`} />
          </div>

          <Cartao titulo="Marcar a reunião">
            <Formulario acao={guardarReuniao} botao="Guardar reunião" limpar={false}>
              <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
                <div>
                  <label htmlFor="r-data" className={rotulo}>Data</label>
                  <input id="r-data" name="data" type="date" defaultValue={reuniao?.data ?? ""} className={campo} />
                </div>
                <div>
                  <label htmlFor="r-hora" className={rotulo}>Hora (opcional)</label>
                  <input id="r-hora" name="hora" type="time" defaultValue={reuniao?.hora ?? ""} className={campo} />
                </div>
              </div>
            </Formulario>
          </Cartao>

          <Cartao titulo="Pontos a tratar até à reunião">
            <Formulario acao={criarPasso} botao="Adicionar ponto">
              <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
                <div className="sm:col-span-2">
                  <label htmlFor="p-texto" className={rotulo}>Novo ponto</label>
                  <input id="p-texto" name="texto" required placeholder="O que há a tratar até à reunião" className={campo} />
                </div>
                <Responsavel id="p-resp" />
              </div>
            </Formulario>
            {passos.length ? (
              <ul className="mt-4 divide-y divide-linha">
                {passos.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-1 gap-y-2 py-2">
                    <form action={alternarPasso} className="min-w-0 flex-1">
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="feito" value={String(p.feito)} />
                      <button className="flex min-h-[44px] w-full items-center gap-3 text-left" aria-pressed={p.feito}>
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${p.feito ? "border-verde bg-verde text-white" : "border-linha"}`} aria-hidden>
                          {p.feito && (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                          )}
                        </span>
                        <span className={`min-w-0 flex-1 text-base ${p.feito ? "text-secundario line-through" : "text-tinta"}`}>{p.texto}</span>
                        {p.responsavel && <Etiqueta cor={p.feito ? "cinza" : "azul"}>{p.responsavel}</Etiqueta>}
                      </button>
                    </form>
                    <details className="shrink-0 [&[open]]:order-last [&[open]]:basis-full">
                      <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center rounded-full px-4 text-sm font-semibold text-azul hover:bg-azul-suave [&::-webkit-details-marker]:hidden">Editar</summary>
                      <div className="mt-2 rounded-2xl border border-linha p-4">
                        <Formulario acao={editarPasso} botao="Guardar" limpar={false}>
                          <input type="hidden" name="id" value={p.id} />
                          <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
                            <div className="sm:col-span-2">
                              <label htmlFor={`e-texto-${p.id}`} className={rotulo}>Ponto</label>
                              <input id={`e-texto-${p.id}`} name="texto" required defaultValue={p.texto} className={campo} />
                            </div>
                            <Responsavel id={`e-resp-${p.id}`} valor={p.responsavel} />
                          </div>
                        </Formulario>
                      </div>
                    </details>
                    <form action={apagarPasso} className="shrink-0">
                      <input type="hidden" name="id" value={p.id} />
                      <BotaoConfirmar texto="Apagar" pergunta="Apagar este ponto?" />
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4"><Vazio texto="Ainda não há pontos. Escreve o primeiro acima." /></div>
            )}
          </Cartao>
        </>
      )}
    </>
  );
}
