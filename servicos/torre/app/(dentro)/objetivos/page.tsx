import { exigirSocio } from "@/lib/sessao";
import { guardarObjetivos } from "../../acoes";
import { Formulario } from "@/components/Formulario";
import { Cartao, Numero, Titulo, Vazio, campo, rotulo } from "@/components/ui";

const CAMPOS = [
  { chave: "criativos_meta", texto: "Criativos a rodar por mês em Meta Ads" },
  { chave: "chamadas", texto: "Chamadas a fazer por mês" },
  { chave: "reunioes", texto: "Reuniões a fazer por mês" },
  { chave: "clientes_fechados", texto: "Clientes fechados por mês" },
] as const;

export default async function Objetivos() {
  const { s } = await exigirSocio();
  const { data, error } = await s.from("objetivos").select("chave, valor");
  const v: Record<string, number> = {};
  for (const l of (data ?? []) as { chave: string; valor: number }[]) v[l.chave] = l.valor;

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
        </>
      )}
    </>
  );
}
