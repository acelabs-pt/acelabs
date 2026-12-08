import { exigirSocio } from "@/lib/sessao";
import { data as formatarData, hojeLisboa } from "@/lib/texto";
import { alternarPasso, apagarPasso, arquivarFeitos, arquivarPasso, criarPasso, editarPasso, guardarReuniao } from "../../acoes";
import { Formulario } from "@/components/Formulario";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import { CopiarTexto } from "@/components/CopiarTexto";
import { Cartao, Etiqueta, Numero, Segmentos, Titulo, Vazio, botaoSecundario, campo, rotulo } from "@/components/ui";

type Passo = {
  id: string;
  texto: string;
  feito: boolean;
  responsavel: string | null;
  prazo: string | null;
  urgente: boolean;
  notas: string | null;
  feito_em: string | null;
  arquivado_em: string | null;
};

// "Os dois" aparece no filtro de cada um.
const FILTROS = [
  { valor: "", texto: "Todos", serve: () => true },
  { valor: "miguel", texto: "Miguel", serve: (p: Passo) => p.responsavel === "Miguel" || p.responsavel === "Os dois" },
  { valor: "pedro", texto: "Pedro", serve: (p: Passo) => p.responsavel === "Pedro" || p.responsavel === "Os dois" },
  { valor: "sem", texto: "Sem responsável", serve: (p: Passo) => !p.responsavel },
];

const dias = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86400000);

const ligacao = "inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-semibold text-azul hover:bg-azul-suave";

/** Os campos de um ponto, iguais a criar e a editar. */
function Campos({ id, p, responsavel }: { id: string; p?: Passo; responsavel?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-4 [&>*]:min-w-0">
      <div className="sm:col-span-2">
        <label htmlFor={`${id}-texto`} className={rotulo}>{p ? "Ponto" : "Novo ponto"}</label>
        <input id={`${id}-texto`} name="texto" required defaultValue={p?.texto} placeholder="O que há a tratar até à reunião" className={campo} />
      </div>
      <div>
        <label htmlFor={`${id}-resp`} className={rotulo}>Responsável</label>
        <select id={`${id}-resp`} name="responsavel" defaultValue={p?.responsavel ?? responsavel ?? ""} className={campo}>
          <option value="">Sem responsável</option>
          <option value="Miguel">Miguel</option>
          <option value="Pedro">Pedro</option>
          <option value="Os dois">Os dois</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-prazo`} className={rotulo}>Data limite (opcional)</label>
        <input id={`${id}-prazo`} name="prazo" type="date" defaultValue={p?.prazo ?? ""} className={campo} />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-notas`} className={rotulo}>Notas (opcional)</label>
        <textarea id={`${id}-notas`} name="notas" rows={2} defaultValue={p?.notas ?? ""} className={campo} />
      </div>
      <label className="flex min-h-[44px] items-center gap-2 self-end text-base text-tinta">
        <input type="checkbox" name="urgente" defaultChecked={p?.urgente} className="h-5 w-5" /> Urgente
      </label>
    </div>
  );
}

function Prazo({ p, hoje }: { p: Passo; hoje: string }) {
  if (!p.prazo) return null;
  if (p.feito) return <Etiqueta cor="cinza">{formatarData(p.prazo)}</Etiqueta>;
  const d = dias(hoje, p.prazo);
  const texto = d < 0 ? `Atrasado: ${formatarData(p.prazo)}` : d === 0 ? "Para hoje" : d === 1 ? "Para amanhã" : `Até ${formatarData(p.prazo)}`;
  return <Etiqueta cor={d <= 1 ? "ambar" : "cinza"}>{texto}</Etiqueta>;
}

export default async function Reuniao({ searchParams }: { searchParams: { quem?: string; vista?: string } }) {
  const { s } = await exigirSocio();
  const hoje = hojeLisboa();
  const [r1, r2] = await Promise.all([
    s.from("reuniao").select("data, hora").eq("chave", "proxima").maybeSingle(),
    s.from("proximos_passos").select("id, texto, feito, responsavel, prazo, urgente, notas, feito_em, arquivado_em").order("criado_em"),
  ]);
  const erro = r1.error ?? r2.error;
  const reuniao = r1.data as { data: string | null; hora: string | null } | null;
  const todos = (r2.data ?? []) as Passo[];

  const filtro = FILTROS.find((f) => f.valor === (searchParams.quem ?? "")) ?? FILTROS[0];
  const arquivo = searchParams.vista === "arquivo";
  const endereco = (quem: string, verArquivo = arquivo) => {
    const q = new URLSearchParams();
    if (quem) q.set("quem", quem);
    if (verArquivo) q.set("vista", "arquivo");
    return q.size ? `/reuniao?${q}` : "/reuniao";
  };

  const ativos = todos.filter((p) => !p.arquivado_em);
  const arquivados = todos.filter((p) => p.arquivado_em).sort((a, b) => b.arquivado_em!.localeCompare(a.arquivado_em!));
  const feitos = ativos.filter((p) => p.feito).length;
  const atrasados = ativos.filter((p) => !p.feito && p.prazo && p.prazo < hoje).length;
  const base = arquivo ? arquivados : ativos;
  // Por tratar primeiro: urgentes, depois pela data limite (sem data no fim). A ordenação mantém a ordem de criação nos empates.
  const lista = base.filter(filtro.serve);
  if (!arquivo) {
    lista.sort((a, b) => Number(a.feito) - Number(b.feito) || Number(b.urgente) - Number(a.urgente) || (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999"));
  }

  let quando = "Sem data marcada";
  let nota: string | undefined;
  if (reuniao?.data) {
    const d = dias(hoje, reuniao.data);
    quando = formatarData(reuniao.data) + (reuniao.hora ? `, ${reuniao.hora}` : "");
    nota = d === 0 ? "É hoje" : d === 1 ? "É amanhã" : d > 1 ? `Daqui a ${d} dias` : "Já passou: marca a seguinte";
  }

  const porTratar = lista.filter((p) => !p.feito);
  const resumo = [
    `Próxima reunião: ${quando}`,
    filtro.valor ? `Filtro: ${filtro.texto}` : "",
    "",
    ...porTratar.map((p) => {
      const extra = [p.responsavel, p.prazo ? `até ${formatarData(p.prazo)}` : "", p.urgente ? "urgente" : ""].filter(Boolean).join(", ");
      return `- ${p.texto}${extra ? ` (${extra})` : ""}`;
    }),
  ].filter((l, i) => l || i === 2).join("\n");

  return (
    <>
      <Titulo titulo="Próxima reunião" texto="Os pontos a tratar até à próxima reunião e quem é responsável por cada um." />
      {erro ? (
        <Vazio texto="Faltam tabelas ou colunas da reunião. Corre o ficheiro supabase/migration_reuniao.sql no Supabase da Torre." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero legenda="Próxima reunião" valor={quando} nota={nota} />
            <Numero legenda="Pontos por tratar" valor={String(ativos.length - feitos)} nota={`${feitos} de ${ativos.length} feitos`} />
            <Numero legenda="Atrasados" valor={String(atrasados)} nota={atrasados ? "Passaram a data limite" : "Nada em atraso"} />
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

          {!arquivo && (
            <Cartao titulo="Novo ponto">
              <Formulario key={filtro.valor} acao={criarPasso} botao="Adicionar ponto">
                <Campos id="novo" responsavel={filtro.valor === "miguel" || filtro.valor === "pedro" ? filtro.texto : ""} />
              </Formulario>
            </Cartao>
          )}

          <Cartao
            titulo={arquivo ? "Arquivo" : "Pontos a tratar até à reunião"}
            acao={<a href={endereco(filtro.valor, !arquivo)} className={ligacao}>{arquivo ? "Voltar aos pontos" : `Arquivo (${arquivados.length})`}</a>}
          >
            <Segmentos
              atual={filtro.valor}
              opcoes={FILTROS.map((f) => ({ valor: f.valor, texto: f.texto, href: endereco(f.valor), n: arquivo ? undefined : base.filter((p) => !p.feito && f.serve(p)).length }))}
            />
            {lista.length ? (
              <ul className="mt-4 divide-y divide-linha">
                {lista.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-start gap-x-1 gap-y-2 py-3">
                    <form action={alternarPasso} className="min-w-0 flex-1 basis-60">
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="feito" value={String(p.feito)} />
                      <button disabled={arquivo} className="flex min-h-[44px] w-full items-start gap-3 py-2 text-left" aria-pressed={p.feito}>
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${p.feito ? "border-verde bg-verde text-white" : "border-linha"}`} aria-hidden>
                          {p.feito && (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block break-words text-base ${p.feito ? "text-secundario line-through" : "text-tinta"}`}>{p.texto}</span>
                          {p.notas && <span className="mt-0.5 block whitespace-pre-line break-words text-sm text-secundario">{p.notas}</span>}
                          <span className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
                            {p.urgente && !p.feito && <Etiqueta cor="ambar">Urgente</Etiqueta>}
                            <Prazo p={p} hoje={hoje} />
                            {p.responsavel && <Etiqueta cor={p.feito ? "cinza" : "azul"}>{p.responsavel}</Etiqueta>}
                          </span>
                        </span>
                      </button>
                    </form>
                    {!arquivo && (
                      <details className="shrink-0 [&[open]]:order-last [&[open]]:basis-full">
                        <summary className={`${ligacao} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>Editar</summary>
                        <div className="mt-2 rounded-2xl border border-linha p-4">
                          <Formulario acao={editarPasso} botao="Guardar" limpar={false}>
                            <input type="hidden" name="id" value={p.id} />
                            <Campos id={`e-${p.id}`} p={p} />
                          </Formulario>
                        </div>
                      </details>
                    )}
                    <form action={arquivarPasso} className="shrink-0">
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="repor" value={String(arquivo)} />
                      <button className={ligacao}>{arquivo ? "Repor" : "Arquivar"}</button>
                    </form>
                    {arquivo && (
                      <form action={apagarPasso} className="shrink-0">
                        <input type="hidden" name="id" value={p.id} />
                        <BotaoConfirmar texto="Apagar de vez" pergunta="Apagar este ponto de vez? Não se desfaz." />
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4">
                <Vazio texto={arquivo ? "Não há pontos arquivados neste filtro." : ativos.length ? "Não há pontos neste filtro." : "Ainda não há pontos. Escreve o primeiro acima."} />
              </div>
            )}
            {!arquivo && (porTratar.length > 0 || feitos > 0) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {porTratar.length > 0 && <CopiarTexto texto={resumo} rotulo="Copiar lista" />}
                {feitos > 0 && (
                  <form action={arquivarFeitos}>
                    <button className={botaoSecundario}>Arquivar os feitos ({feitos})</button>
                  </form>
                )}
              </div>
            )}
          </Cartao>
        </>
      )}
    </>
  );
}
