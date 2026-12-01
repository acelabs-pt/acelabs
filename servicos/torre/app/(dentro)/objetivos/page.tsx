import { exigirSocio } from "@/lib/sessao";
import { guardarObjetivos, registarChamada } from "../../acoes";
import { data as dataCurta, hojeLisboa } from "@/lib/texto";
import { Formulario } from "@/components/Formulario";
import { Cartao, Numero, Titulo, Vazio, campo, rotulo } from "@/components/ui";

const CAMPOS = [
  { chave: "criativos_meta", texto: "Criativos a rodar por mês em Meta Ads" },
  { chave: "chamadas", texto: "Chamadas a fazer por mês" },
  { chave: "reunioes", texto: "Reuniões a fazer por mês" },
  { chave: "clientes_fechados", texto: "Clientes fechados por mês" },
] as const;

type Chamada = { id: string; consultor: string; marca: string | null; contacto: string | null; atendeu: boolean; observacoes: string | null; data: string; criado_em: string };

const MARCAS = ["Remax", "Century 21", "ERA", "Keller Williams", "Zome", "Outra"];

const pilula = "inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-linha bg-white px-5 text-base font-semibold text-tinta peer-checked:border-azul peer-checked:bg-azul peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-azul/30";

export default async function Objetivos() {
  const { s } = await exigirSocio();
  const { data, error } = await s.from("objetivos").select("chave, valor");
  const v: Record<string, number> = {};
  for (const l of (data ?? []) as { chave: string; valor: number }[]) v[l.chave] = l.valor;

  // Chamadas do mês (mês de Lisboa).
  const mes = hojeLisboa().slice(0, 7);
  const { data: dadosChamadas, error: erroChamadas } = await s
    .from("chamadas")
    .select("id, consultor, marca, contacto, atendeu, observacoes, data, criado_em")
    .gte("data", `${mes}-01`)
    .order("criado_em", { ascending: false });
  const chamadas = (dadosChamadas ?? []) as Chamada[];
  const atenderam = chamadas.filter((c) => c.atendeu).length;
  const objetivoChamadas = v["chamadas"] ?? 0;

  return (
    <>
      <Titulo titulo="Objetivos mensais" texto="O que temos de atingir em cada mês." />
      {error ? (
        <Vazio texto="A tabela dos objetivos ainda não existe. Corre o ficheiro supabase/migration_objetivos.sql no Supabase da Torre." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {CAMPOS.map((c) => (
              <Numero key={c.chave} legenda={c.texto} valor={String(v[c.chave] ?? 0)} />
            ))}
          </div>
          <Cartao titulo="Definir objetivos">
            <Formulario acao={guardarObjetivos} botao="Guardar objetivos" limpar={false}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
                {CAMPOS.map((c) => (
                  <div key={c.chave}>
                    <label htmlFor={`o-${c.chave}`} className={rotulo}>{c.texto}</label>
                    <input id={`o-${c.chave}`} name={c.chave} type="number" min={0} step={1} inputMode="numeric" defaultValue={v[c.chave] ?? 0} className={`${campo} numero`} />
                  </div>
                ))}
              </div>
            </Formulario>
          </Cartao>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero legenda="Chamadas este mês" valor={erroChamadas ? "-" : `${chamadas.length}${objetivoChamadas ? ` de ${objetivoChamadas}` : ""}`} />
            <Numero legenda="Atenderam" valor={erroChamadas ? "-" : String(atenderam)} nota={chamadas.length ? `${Math.round((atenderam / chamadas.length) * 100)}% das chamadas` : undefined} />
          </div>

          {erroChamadas ? (
            <Vazio texto="A tabela das chamadas ainda não existe. Corre o ficheiro supabase/migration_chamadas.sql no Supabase da Torre." />
          ) : (
            <>
              <Cartao titulo="Adicionar chamada">
                <Formulario acao={registarChamada} botao="Adicionar">
                  <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                    <div>
                      <label htmlFor="c-consultor" className={rotulo}>Consultor</label>
                      <input id="c-consultor" name="consultor" required autoComplete="off" className={campo} />
                    </div>
                    <div>
                      <label htmlFor="c-marca" className={rotulo}>Marca</label>
                      <input id="c-marca" name="marca" list="c-marcas" autoComplete="off" className={campo} />
                      <datalist id="c-marcas">
                        {MARCAS.map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label htmlFor="c-contacto" className={rotulo}>Contacto (telemóvel ou email)</label>
                      <input id="c-contacto" name="contacto" autoComplete="off" className={campo} />
                    </div>
                    <fieldset>
                      <legend className={rotulo}>A chamada</legend>
                      <div className="flex flex-wrap gap-2">
                        <label>
                          <input type="radio" name="atendeu" value="sim" className="peer sr-only" />
                          <span className={pilula}>Atendeu</span>
                        </label>
                        <label>
                          <input type="radio" name="atendeu" value="nao" defaultChecked className="peer sr-only" />
                          <span className={pilula}>Não atendeu</span>
                        </label>
                      </div>
                    </fieldset>
                    <div className="sm:col-span-2">
                      <label htmlFor="c-obs" className={rotulo}>Observações</label>
                      <textarea id="c-obs" name="observacoes" rows={2} className={campo} />
                    </div>
                  </div>
                </Formulario>
              </Cartao>

              <Cartao titulo={`Chamadas deste mês (${chamadas.length})`}>
                {chamadas.length ? (
                  <ul className="divide-y divide-linha">
                    {chamadas.map((c) => (
                      <li key={c.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-base font-medium text-tinta">{c.consultor}</p>
                          <p className="truncate text-sm text-secundario">{[c.marca, c.contacto, dataCurta(c.data)].filter(Boolean).join(" · ")}</p>
                          {c.observacoes && <p className="mt-1 whitespace-pre-line text-sm text-tinta">{c.observacoes}</p>}
                        </div>
                        <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${c.atendeu ? "bg-verde-suave text-tinta" : "bg-black/5 text-secundario"}`}>{c.atendeu ? "Atendeu" : "Não atendeu"}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Vazio texto="Ainda não há chamadas este mês." />
                )}
              </Cartao>
            </>
          )}
        </>
      )}
    </>
  );
}
