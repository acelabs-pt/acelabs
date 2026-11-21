import Link from "next/link";
import { euros } from "@/lib/dinheiro";
import { data } from "@/lib/texto";
import { ETAPAS, ROTULO_CANAL, ROTULO_ESTADO_LEAD, atividadeSemana, atrasado, semPasso, type Lead, type Pressupostos } from "@/lib/comercial";
import { ROTULO_PRODUTO, type Socio } from "@/lib/tipos";
import { criarLead } from "@/app/acoes-comercial";
import { Formulario } from "@/components/Formulario";
import CamposLead from "@/components/CamposLead";
import JuntarTesters from "@/components/JuntarTesters";
import { Cartao, Etiqueta, Numero, Vazio } from "@/components/ui";

function Progresso({ rotulo, feito, meta }: { rotulo: string; feito: number; meta: number }) {
  const pct = meta ? Math.min(100, Math.round((feito / meta) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-tinta">{rotulo}</span>
        <span className="numero text-sm text-secundario">
          <span className="font-semibold text-tinta">{feito}</span>
          {meta ? ` de ${meta}` : ""}
        </span>
      </div>
      {meta > 0 && (
        <div className="mt-1.5 h-2 rounded-full bg-black/5" role="progressbar" aria-valuemin={0} aria-valuemax={meta} aria-valuenow={feito} aria-label={rotulo}>
          <div className={`h-2 rounded-full ${pct >= 100 ? "bg-verde" : "bg-azul"}`} style={{ width: `${Math.max(3, pct)}%` }} />
        </div>
      )}
    </div>
  );
}

export function LinhaLead({ l, hoje, socios }: { l: Lead; hoje: string; socios: Socio[] }) {
  const dono = socios.find((s) => s.id === l.dono)?.nome;
  const tarde = atrasado(l, hoje);
  return (
    <li>
      <Link href={`/comercial/leads/${l.id}`} className="flex items-center gap-3 py-3 hover:bg-black/[0.02]">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium text-tinta">
            {l.nome}
            {l.empresa ? <span className="font-normal text-secundario"> · {l.empresa}</span> : null}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secundario">
            <Etiqueta cor={ROTULO_ESTADO_LEAD[l.estado].cor}>{ROTULO_ESTADO_LEAD[l.estado].texto}</Etiqueta>
            <span>{ROTULO_PRODUTO[l.produto]}</span>
            <span>{ROTULO_CANAL[l.canal]}</span>
            {dono && <span>com {dono}</span>}
            {l.proximo_passo && <span className={tarde ? "font-semibold text-ambar-texto" : ""}>{l.proximo_passo}</span>}
          </span>
        </span>
        <span className="shrink-0 text-right">
          {l.proximo_em ? (
            <span className={`numero block text-sm font-semibold ${tarde ? "text-ambar-texto" : l.proximo_em === hoje ? "text-azul" : "text-tinta"}`}>
              {tarde ? `atrasado, ${data(l.proximo_em)}` : l.proximo_em === hoje ? "hoje" : data(l.proximo_em)}
            </span>
          ) : semPasso(l) ? (
            <span className="block text-sm font-semibold text-ambar-texto">sem próximo passo</span>
          ) : null}
          {l.valor_mensal > 0 && <span className="numero block text-xs text-secundario">{euros(l.valor_mensal)}/mês</span>}
        </span>
      </Link>
    </li>
  );
}

export default function Funil({ leads, abertos, p, socios, socioId, hoje, novo, testersFora }: { leads: Lead[]; abertos: Lead[]; p: Pressupostos; socios: Socio[]; socioId: string; hoje: string; novo: boolean; testersFora: number }) {
  const semana = atividadeSemana(leads, hoje);
  const mes = hoje.slice(0, 7);
  const ganhosMes = leads.filter((l) => l.estado === "ganho" && l.fechado_em?.startsWith(mes));
  const propostas = abertos.filter((l) => l.estado === "proposta");
  const atrasados = abertos.filter((l) => atrasado(l, hoje));
  const semProximo = abertos.filter(semPasso);
  // Próximos passos: os atrasados primeiro, depois por data; os sem data no fim (pedem um passo).
  const agenda = abertos.slice().sort((a, b) => (a.proximo_em ?? "9999").localeCompare(b.proximo_em ?? "9999") || a.nome.localeCompare(b.nome, "pt"));
  const fechados = leads.filter((l) => l.estado === "ganho" || l.estado === "perdido");
  const motivos = new Map<string, number>();
  for (const l of leads) if (l.estado === "perdido" && l.motivo_perda) motivos.set(l.motivo_perda, (motivos.get(l.motivo_perda) ?? 0) + 1);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Leads em aberto" valor={String(abertos.length)} nota={semProximo.length ? `${semProximo.length} sem próximo passo` : "Todos com próximo passo"} />
        <Numero legenda="Em proposta" valor={`${euros(propostas.reduce((s, l) => s + l.valor_mensal, 0))}/mês`} nota={`${propostas.length} ${propostas.length === 1 ? "proposta" : "propostas"}, ${euros(propostas.reduce((s, l) => s + l.valor_setup, 0))} de arranque`} />
        <Numero legenda="Ganhos este mês" valor={String(ganhosMes.length)} nota={`${euros(ganhosMes.reduce((s, l) => s + l.valor_mensal, 0))} por mês`} />
        <Numero legenda="Passos atrasados" valor={String(atrasados.length)} nota={atrasados.length ? "Tratar antes de prospetar mais" : "Nada atrasado"} />
      </div>

      {testersFora > 0 && (
        <Cartao titulo="Testers fora do funil">
          <p className="mb-3 text-base text-secundario">Os testers do Cockpit acabam o teste a 31/12. São a primeira receita: põe-nos no funil com o próximo passo de conversão.</p>
          <JuntarTesters n={testersFora} />
        </Cartao>
      )}

      {novo && (
        <section id="novo" className="scroll-mt-24 rounded-3xl border border-linha bg-white p-5" aria-label="Novo lead">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-tinta">Novo lead</h2>
            <Link href="/comercial" className="text-sm font-semibold text-secundario hover:text-tinta">Fechar</Link>
          </div>
          <Formulario acao={criarLead} botao="Guardar lead">
            <CamposLead socios={socios} socioAtual={socioId} />
          </Formulario>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao titulo="Esta semana" className="lg:col-span-1" acao={<span className="text-sm text-secundario">desde {data(semana.desde)}</span>}>
          <div className="space-y-4">
            <Progresso rotulo="Contactos feitos" feito={semana.contactados} meta={p.atividade.contactos} />
            <Progresso rotulo="Conversas" feito={semana.conversas} meta={p.atividade.conversas} />
            <dl className="grid grid-cols-3 gap-2 border-t border-linha pt-3 text-center">
              {[
                ["Leads novos", semana.novos],
                ["Propostas", semana.propostas],
                ["Ganhos", semana.ganhos],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <dt className="text-xs text-secundario">{k}</dt>
                  <dd className="numero text-xl font-bold text-tinta">{v}</dd>
                </div>
              ))}
            </dl>
            {!p.atividade.contactos && <p className="text-sm text-secundario">Define as metas da semana no Simulador.</p>}
          </div>
        </Cartao>

        <Cartao titulo="Por etapa" className="lg:col-span-2">
          <ul className="space-y-2">
            {ETAPAS.map((e) => {
              const n = e === "ganho" ? leads.filter((l) => l.estado === "ganho").length : leads.filter((l) => l.estado === e).length;
              const max = Math.max(1, ...ETAPAS.map((x) => leads.filter((l) => l.estado === x).length));
              return (
                <li key={e} className="flex items-center gap-3">
                  <span className="w-44 shrink-0 text-sm text-tinta">{ROTULO_ESTADO_LEAD[e].texto}</span>
                  <span className="h-6 flex-1 rounded-lg bg-black/5">
                    <span className={`block h-6 rounded-lg ${e === "ganho" ? "bg-verde" : "bg-azul/80"}`} style={{ width: `${n ? Math.max(4, (n / max) * 100) : 0}%` }} />
                  </span>
                  <span className="numero w-8 shrink-0 text-right text-sm font-semibold text-tinta">{n}</span>
                </li>
              );
            })}
            <li className="flex items-center gap-3 pt-1 text-sm text-secundario">
              <span className="w-44 shrink-0">Perdidos</span>
              <span className="flex-1">{motivos.size ? [...motivos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, n]) => `${m} (${n})`).join(", ") : ""}</span>
              <span className="numero w-8 shrink-0 text-right font-semibold">{leads.filter((l) => l.estado === "perdido").length}</span>
            </li>
          </ul>
        </Cartao>
      </div>

      <Cartao titulo="Próximos passos" acao={<span className="numero text-sm text-secundario">{abertos.length} em aberto</span>}>
        {agenda.length ? (
          <ul className="divide-y divide-linha">
            {agenda.map((l) => (
              <LinhaLead key={l.id} l={l} hoje={hoje} socios={socios} />
            ))}
          </ul>
        ) : (
          <Vazio texto="Ainda não há leads em aberto. Regista o primeiro: cada pessoa com quem falas sobre o Cockpit ou o CPCV." link="/comercial?novo=1#novo" rotuloLink="Novo lead" />
        )}
      </Cartao>

      {fechados.length > 0 && (
        <details className="rounded-3xl border border-linha bg-white p-5">
          <summary className="cursor-pointer text-lg font-semibold text-tinta">Fechados ({fechados.length})</summary>
          <ul className="mt-3 divide-y divide-linha">
            {fechados.map((l) => (
              <LinhaLead key={l.id} l={l} hoje={hoje} socios={socios} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
