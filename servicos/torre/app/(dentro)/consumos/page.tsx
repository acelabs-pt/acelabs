import { exigirSocio } from "@/lib/sessao";
import { lerConsumos, lerRegistos, temChaveAdmin } from "@/lib/consumos-anthropic";
import { dolares, somarPor } from "@/lib/consumos";
import { data, hojeLisboa } from "@/lib/texto";
import { apagarRegistoCredito, criarRegistoCredito } from "../../acoes";
import { Formulario } from "@/components/Formulario";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import { Cartao, Numero, Titulo, Vazio, campo, rotulo } from "@/components/ui";

const NOME_TIPO = { saldo: "Saldo lido na consola", carregamento: "Carregamento", minimo: "Mínimo para avisar" } as const;

function Barras({ linhas }: { linhas: [string, number][] }) {
  const maior = Math.max(...linhas.map((l) => l[1]), 1);
  return (
    <ul className="space-y-3">
      {linhas.map(([nome, v]) => (
        <li key={nome}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-tinta">{nome}</span>
            <span className="numero whitespace-nowrap text-secundario">{dolares(v)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-black/5">
            <div className="h-2 rounded-full bg-azul" style={{ width: `${(v / maior) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function CampoUsd({ tipo, texto }: { tipo: keyof typeof NOME_TIPO; texto: string }) {
  return (
    <>
      <input type="hidden" name="tipo" value={tipo} />
      <label className="block">
        <span className={rotulo}>{texto}</span>
        <input name="valor" inputMode="decimal" required placeholder="0,00" className={campo} />
      </label>
    </>
  );
}

export default async function Consumos() {
  const { s } = await exigirSocio();
  const registos = await lerRegistos(s);
  const titulo = <Titulo titulo="Consumos da API" texto="Quanto se gasta na Anthropic e quanto resta carregado. Valores em dólares." />;
  if (!registos)
    return (
      <div className="space-y-6">
        {titulo}
        <Vazio texto="Falta correr o SQL supabase/migration_consumos.sql no Supabase da Torre." />
      </div>
    );

  const hoje = hojeLisboa();
  const c = await lerConsumos(registos, hoje);
  const linhas = c.custos?.linhas ?? [];
  const doMes = linhas.filter((l) => l.dia.startsWith(hoje.slice(0, 7))).reduce((a, l) => a + l.centimos, 0);
  const porApp = somarPor(linhas, "chave").map(([id, v]) => [id ? (c.custos?.nomes[id] ?? "Chave apagada") : "Sem chave (consola ou login)", v] as [string, number]);
  const porModelo = somarPor(linhas, "modelo").map(([m, v]) => [m || "Outros custos", v] as [string, number]);
  const porDia = somarPor(linhas, "dia").sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <div className="space-y-6">
      {titulo}

      {c.erro && <p role="alert" className="rounded-2xl bg-ambar-fundo px-4 py-3 text-sm text-ambar-texto">{c.erro}</p>}
      {c.baixo && (
        <p role="alert" className="rounded-2xl bg-ambar-fundo px-4 py-3 text-base font-semibold text-ambar-texto">
          Está na altura de carregar créditos.{" "}
          <a href="https://platform.claude.com/settings/billing" target="_blank" rel="noreferrer" className="underline">
            Abrir a faturação da Anthropic
          </a>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero
          legenda="Saldo estimado"
          valor={c.saldo === null ? "Por indicar" : dolares(c.saldo)}
          tom={c.baixo ? "vermelho" : undefined}
          nota={c.leitura ? (c.gasto === null ? "sem descontar o gasto" : `lido a ${data(c.leitura.quando.slice(0, 10))}`) : "escreve o saldo da consola"}
        />
        <Numero legenda="Dura cerca de" valor={c.dias === null ? "Sem dados" : `${c.dias} dias`} nota="ao ritmo dos últimos 31 dias" />
        <Numero legenda="Gasto este mês" valor={c.custos ? dolares(doMes) : "Sem dados"} />
        <Numero legenda="Últimos 31 dias" valor={c.custos ? dolares(c.total) : "Sem dados"} />
      </div>

      {!temChaveAdmin() && (
        <Cartao titulo="Ligar à Anthropic">
          <p className="text-base text-secundario">O gasto aparece sozinho depois de a Torre ter uma chave de administrador:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-base text-tinta">
            <li>Na consola da Anthropic, em Settings, confirmar que a conta é uma organização (uma conta individual não cria estas chaves).</li>
            <li>Em Settings, Admin keys, criar uma chave.</li>
            <li>Guardá-la como ANTHROPIC_ADMIN_KEY no .env.local e na Vercel (variável sensível) e publicar a Torre outra vez.</li>
          </ol>
        </Cartao>
      )}

      {c.custos && (
        <>
          {linhas.length === 0 ? (
            <Vazio texto="A Anthropic não reporta gastos nos últimos 31 dias." />
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Cartao titulo="Por aplicação (chave)">
                <Barras linhas={porApp} />
              </Cartao>
              <Cartao titulo="Por modelo">
                <Barras linhas={porModelo} />
              </Cartao>
              <Cartao titulo="Por dia" className="lg:col-span-2">
                <div className="max-h-80 overflow-y-auto pr-2">
                  <Barras linhas={porDia.map(([d, v]) => [data(d), v])} />
                </div>
              </Cartao>
            </div>
          )}
          <p className="text-sm text-secundario">Os dados da Anthropic chegam com até 24 horas de atraso. Para valores faturados, conta a fatura.</p>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo="Acertar o saldo">
          <Formulario acao={criarRegistoCredito} botao="Guardar saldo">
            <CampoUsd tipo="saldo" texto="Saldo que a consola mostra agora (USD)" />
          </Formulario>
        </Cartao>
        <Cartao titulo="Registar carregamento">
          <Formulario acao={criarRegistoCredito} botao="Guardar carregamento">
            <CampoUsd tipo="carregamento" texto="Valor carregado, sem IVA (USD)" />
          </Formulario>
        </Cartao>
        <Cartao titulo="Quando avisar">
          <Formulario acao={criarRegistoCredito} botao="Guardar mínimo">
            <CampoUsd tipo="minimo" texto={`Avisar abaixo de (agora ${dolares(c.minimo)})`} />
          </Formulario>
        </Cartao>
      </div>

      {registos.length > 0 && (
        <Cartao titulo="Registos">
          <ul className="divide-y divide-linha">
            {registos.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-tinta">
                  {NOME_TIPO[r.tipo]} <span className="text-secundario">{data(r.quando.slice(0, 10))}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="numero whitespace-nowrap text-tinta">{dolares(r.valor)}</span>
                  <form action={apagarRegistoCredito}>
                    <input type="hidden" name="id" value={r.id} />
                    <BotaoConfirmar texto="Apagar" pergunta="Apagar este registo?" />
                  </form>
                </span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </div>
  );
}
