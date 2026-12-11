import { exigirSocio } from "@/lib/sessao";
import { acessosConfigurados, lerUsoCockpit } from "@/lib/cockpitAcessos";
import {
  ESTADOS_USO,
  TIPOS_ATIVIDADE,
  contarEstados,
  diasDesde,
  estadoPortal,
  estadoUso,
  nomeAgente,
  ordenarUso,
  serieDias,
  somaDias,
  type EmpresaUso,
  type EstadoPortal,
  type EstadoUso,
  type MercadoUso,
} from "@/lib/uso";
import { data, dataHora, hojeLisboa } from "@/lib/texto";
import { atualizarUsoCockpit } from "../../acoes";
import { Cartao, Etiqueta, Numero, Segmentos, Titulo, Vazio, botaoSecundario } from "@/components/ui";

export const dynamic = "force-dynamic";

const NOME_NOTIFICACAO: Record<string, string> = { ios: "iPhone", android: "Android", web: "Browser" };

function ha(dias: number | null): string {
  if (dias === null) return "nunca";
  if (dias === 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

/** 30 barras, uma por dia, da mais antiga (esquerda) para hoje (direita). */
function Grafico({ dias, hoje }: { dias: Record<string, number>; hoje: string }) {
  const serie = serieDias(dias, hoje, 30);
  const maior = Math.max(...serie.map((d) => d.n), 1);
  return (
    <div className={`flex items-end gap-[3px] h-10`} role="img" aria-label="Ações por dia nos últimos 30 dias">
      {serie.map((d) => (
        <div
          key={d.dia}
          title={`${data(d.dia)}: ${d.n} ${d.n === 1 ? "ação" : "ações"}`}
          className={`flex-1 rounded-sm ${d.n ? "bg-azul" : "bg-black/5"}`}
          style={{ height: d.n ? `${Math.max(15, Math.sqrt(d.n / maior) * 100)}%` : "8%" }}
        />
      ))}
    </div>
  );
}

function Agente({ e, hoje }: { e: EmpresaUso; hoje: string }) {
  const estado = ESTADOS_USO.find((x) => x.valor === estadoUso(e, hoje))!;
  const s7 = somaDias(e.dias, hoje, 7);
  const s30 = somaDias(e.dias, hoje, 30);
  const ultimoLogin = e.membros.map((m) => m.ultimo_login).filter(Boolean).sort().pop() ?? null;
  const notificacoes = Array.from(new Set(e.membros.flatMap((m) => m.notificacoes)));
  const google = e.membros.map((m) => m.google).find(Boolean) ?? null;
  const t = e.totais;
  const tipos = TIPOS_ATIVIDADE.filter(([k]) => e.tipos[k]);
  const maiorTipo = Math.max(...tipos.map(([k]) => e.tipos[k]), 1);

  return (
    <li className="rounded-3xl border border-linha bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-tinta">{nomeAgente(e)}</p>
          <p className="truncate text-sm text-secundario">
            {e.membros.map((m) => m.email).join(", ") || "Sem contas"}
            {e.nome !== nomeAgente(e) && ` · ${e.nome}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Etiqueta cor={estado.cor}>{estado.texto}</Etiqueta>
          {e.estado && <Etiqueta cor="cinza">{e.estado.charAt(0).toUpperCase() + e.estado.slice(1)}</Etiqueta>}
          {e.responsavel && <Etiqueta cor="cinza">{e.responsavel === "pedro" ? "Pedro" : e.responsavel === "miguel" ? "Miguel" : e.responsavel}</Etiqueta>}
        </div>
      </div>

      <p className="mt-3 text-sm text-secundario">
        Última ação <span className="font-semibold text-tinta">{ha(diasDesde(e.ultima_atividade, hoje))}</span> · último login{" "}
        <span className="font-semibold text-tinta">{ultimoLogin ? `${ha(diasDesde(ultimoLogin, hoje))} (${data(ultimoLogin)})` : "nunca"}</span> · conta criada a{" "}
        {data(e.criada_em)}
      </p>

      <div className="mt-4">
        <Grafico dias={e.dias} hoje={hoje} />
        <div className="mt-1 flex justify-between text-xs text-secundario">
          <span>há 30 dias</span>
          <span>hoje</span>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 text-center sm:grid-cols-6">
        {[
          ["7 dias", s7.acoes],
          ["30 dias", s30.acoes],
          ["Dias com uso", `${s30.diasComUso}/30`],
          ["Compradores", t.compradores ?? 0],
          ["Proprietários", t.proprietarios ?? 0],
          ["Angariações", t.angariacoes ?? 0],
        ].map(([rotulo, v]) => (
          <div key={rotulo} className="rounded-2xl bg-black/[0.03] px-2 py-2">
            <dt className="text-xs text-secundario">{rotulo}</dt>
            <dd className="numero text-lg font-semibold text-tinta">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Etiqueta cor={t.tarefas_atrasadas ? "ambar" : "cinza"}>
          {t.tarefas_abertas ?? 0} tarefas por fazer{t.tarefas_atrasadas ? `, ${t.tarefas_atrasadas} atrasadas` : ""}
        </Etiqueta>
        <Etiqueta cor={notificacoes.length ? "verde" : "cinza"}>
          {notificacoes.length ? `Notificações: ${notificacoes.map((n) => NOME_NOTIFICACAO[n] ?? n).join(", ")}` : "Sem notificações"}
        </Etiqueta>
        <Etiqueta cor={google === "ativa" ? "verde" : google === "caiu" ? "ambar" : "cinza"}>
          {google === "ativa" ? "Google Calendar ligado" : google === "caiu" ? "Google Calendar desligou-se" : "Sem Google Calendar"}
        </Etiqueta>
        {(t.sugestoes_enviadas || t.sugestoes_novas) ? (
          <Etiqueta cor="cinza">
            Imóveis do mercado: {t.sugestoes_enviadas ?? 0} enviados, {t.sugestoes_novas ?? 0} por ver
          </Etiqueta>
        ) : null}
      </div>

      {tipos.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-azul">O que fez nos últimos 90 dias</summary>
          <ul className="mt-3 space-y-2">
            {tipos.map(([k, nome]) => (
              <li key={k}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-tinta">{nome}</span>
                  <span className="numero text-secundario">{e.tipos[k]}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-black/5">
                  <div className="h-2 rounded-full bg-azul" style={{ width: `${(e.tipos[k] / maiorTipo) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

const ESTADO_PORTAL: Record<EstadoPortal, { texto: string; cor: "verde" | "ambar" | "cinza" }> = {
  a_receber: { texto: "A receber", cor: "verde" },
  calado: { texto: "Calado", cor: "ambar" },
  parado: { texto: "Parado", cor: "cinza" },
  sem_registo: { texto: "Sem registo", cor: "cinza" },
};

/** Imóveis do mercado: de que portais estão a chegar alertas, quantos anúncios e quantos de particulares. */
function Recolha({ mercado }: { mercado?: MercadoUso | null }) {
  if (mercado === undefined) return null; // função do Cockpit ainda sem esta parte
  return (
    <Cartao titulo="Recolha dos imóveis do mercado">
      {!mercado || !mercado.portais.length ? (
        <p className="text-sm text-secundario">{mercado ? "Ainda não entrou nenhum anúncio." : "O Cockpit não conseguiu ler a recolha desta vez."}</p>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-secundario">
              <tr>
                <th className="px-1 py-2 font-semibold">Portal</th>
                <th className="px-1 py-2 font-semibold">Estado</th>
                <th className="px-1 py-2 text-right font-semibold">Ativos</th>
                <th className="px-1 py-2 text-right font-semibold">Particulares</th>
                <th className="px-1 py-2 text-right font-semibold">Novos ({mercado.dias} dias)</th>
                <th className="px-1 py-2 font-semibold">Último anúncio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {mercado.portais.map((p) => {
                const estado = ESTADO_PORTAL[estadoPortal(p.ultimo_em)];
                const novos = Object.values(p.novos).reduce((x, v) => x + v, 0);
                const pct = p.ativos ? Math.round((p.particulares / p.ativos) * 100) : 0;
                return (
                  <tr key={p.portal}>
                    <td className="px-1 py-2 font-semibold text-tinta">{p.portal}</td>
                    <td className="px-1 py-2"><Etiqueta cor={estado.cor}>{estado.texto}</Etiqueta></td>
                    <td className="px-1 py-2 text-right tabular-nums">{p.ativos.toLocaleString("pt-PT")}</td>
                    <td className="px-1 py-2 text-right tabular-nums">{p.particulares.toLocaleString("pt-PT")} <span className="text-secundario">({pct}%)</span></td>
                    <td className="px-1 py-2 text-right tabular-nums">{novos.toLocaleString("pt-PT")}</td>
                    <td className="px-1 py-2 text-secundario">{p.ultimo_em ? dataHora(p.ultimo_em) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-sm text-secundario">Calado: mais de 36 horas sem alertas (a rotina do Gmail manda um email). Parado: mais de 14 dias, provavelmente a pesquisa foi apagada. Particulares: anúncios marcados como venda particular.</p>
    </Cartao>
  );
}

export default async function Uso({ searchParams }: { searchParams: { estado?: string } }) {
  await exigirSocio();
  const titulo = (
    <Titulo titulo="Uso do Cockpit" texto="Quem usa a app e quanto, por agente. Só contagens e datas, nunca os dados dos clientes deles.">
      <form action={atualizarUsoCockpit}>
        <button className={botaoSecundario}>Atualizar agora</button>
      </form>
    </Titulo>
  );
  if (!acessosConfigurados())
    return (
      <div className="space-y-6">
        {titulo}
        <Vazio texto="A ligação ao Cockpit não está configurada (COCKPIT_ACESSOS_URL e COCKPIT_ACESSOS_TOKEN, ver o LEIAME)." />
      </div>
    );

  const { dados, erro } = await lerUsoCockpit();
  if (!dados)
    return (
      <div className="space-y-6">
        {titulo}
        <p role="alert" className="rounded-2xl bg-ambar-fundo px-4 py-3 text-sm text-ambar-texto">{erro}</p>
      </div>
    );

  const hoje = hojeLisboa();
  const todos = ordenarUso(dados.empresas, hoje);
  const n = contarEstados(todos, hoje);
  const filtro = (ESTADOS_USO.some((x) => x.valor === searchParams.estado) ? searchParams.estado : "todos") as EstadoUso | "todos";
  const lista = filtro === "todos" ? todos.filter((e) => !e.suspensa) : todos.filter((e) => estadoUso(e, hoje) === filtro);

  return (
    <div className="space-y-6">
      {titulo}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Agentes" valor={String(todos.length - n.suspenso)} nota={n.suspenso ? `mais ${n.suspenso} suspensos` : "com conta no Cockpit"} />
        <Numero legenda="Ativos" valor={String(n.ativo)} nota="usaram nos últimos 7 dias" tom={n.ativo ? "verde" : undefined} />
        <Numero legenda="A arrefecer ou parados" valor={String(n.a_arrefecer + n.parado)} nota="há mais de 7 dias sem uso" tom={n.parado ? "vermelho" : undefined} />
        <Numero legenda="Nunca entraram" valor={String(n.nunca_entrou)} nota="têm conta, sem login" />
      </div>

      <Segmentos
        atual={filtro}
        opcoes={[
          { valor: "todos", texto: "Todos", href: "/uso" },
          ...ESTADOS_USO.filter((x) => x.valor !== "suspenso" || n.suspenso).map((x) => ({ valor: x.valor, texto: x.texto, href: `/uso?estado=${x.valor}`, n: n[x.valor] })),
        ]}
      />

      {lista.length ? (
        <ul className="space-y-4">
          {lista.map((e) => (
            <Agente key={e.codigo} e={e} hoje={hoje} />
          ))}
        </ul>
      ) : (
        <Vazio texto={todos.length ? "Nenhum agente neste estado." : "Ainda não há agentes no Cockpit."} />
      )}

      <Recolha mercado={dados.mercado} />

      <Cartao titulo="Como se lê">
        <ul className="list-disc space-y-1 pl-5 text-sm text-secundario">
          <li>Cada agente é uma empresa no Cockpit. Uma ação é algo que o próprio agente criou ou fez: contactos, compradores, proprietários, angariações, chamadas, visitas, propostas, documentos, ações de angariação feitas, tarefas criadas ou feitas, reportes.</li>
          <li>Não contam as tarefas automáticas nem as sugestões de imóveis, que as rotinas criam sozinhas.</li>
          <li>Ativo: fez login ou alguma ação nos últimos 7 dias. A arrefecer: 8 a 14 dias. Parado: mais de 14. O login só conta quando entra de novo; com a sessão aberta, só as ações mostram o uso.</li>
          <li>Dados lidos às {dataHora(dados.gerado_em)}, guardados 10 minutos.</li>
        </ul>
      </Cartao>
    </div>
  );
}
