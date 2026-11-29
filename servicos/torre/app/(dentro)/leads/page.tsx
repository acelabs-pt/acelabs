import Link from "next/link";
import { exigirSocio } from "@/lib/sessao";
import { data } from "@/lib/texto";
import { criarLead, mudarEtapa } from "../../acoes-comercial";
import type { EstadoLead, Lead } from "@/lib/comercial";
import { ROTULO_CANAL } from "@/lib/comercial";
import { Formulario } from "@/components/Formulario";
import { Cartao, Numero, Titulo, Vazio, campo, rotulo } from "@/components/ui";

// O funil de leads tem quatro etapas. Usa a mesma tabela de leads: "Lead" é um lead novo, "Chamada" um lead contactado,
// "Reunião de apresentação" é uma conversa marcada ou feita (ou proposta enviada) e "Cliente fechado" é um lead ganho.
const ETAPAS: { chave: string; texto: string; estados: EstadoLead[]; seguinte?: EstadoLead; botao?: string }[] = [
  { chave: "lead", texto: "Lead", estados: ["novo"], seguinte: "contactado", botao: "Marcar chamada" },
  { chave: "chamada", texto: "Chamada", estados: ["contactado"], seguinte: "conversa", botao: "Marcar reunião" },
  { chave: "reuniao", texto: "Reunião de apresentação", estados: ["conversa", "proposta"], seguinte: "ganho", botao: "Cliente fechado" },
  { chave: "fechado", texto: "Cliente fechado", estados: ["ganho"] },
];

export default async function Leads({ searchParams }: { searchParams: { novo?: string } }) {
  const { s } = await exigirSocio();
  const { data: dados } = await s.from("leads").select("*").order("criado_em", { ascending: false });
  const leads = (dados ?? []) as Lead[];
  const perdidos = leads.filter((l) => l.estado === "perdido").length;

  // Funil: quantos chegaram a cada etapa (um lead perdido conta nas etapas que atingiu).
  const chegouChamada = (l: Lead) => ["contactado", "conversa", "proposta", "ganho"].includes(l.estado) || !!l.contactado_em;
  const chegouReuniao = (l: Lead) => ["conversa", "proposta", "ganho"].includes(l.estado) || !!l.conversa_em;
  const total = leads.length;
  const chamadas = leads.filter(chegouChamada).length;
  const reunioes = leads.filter(chegouReuniao).length;
  const fechados = leads.filter((l) => l.estado === "ganho").length;
  const niveis = [total, chamadas, reunioes, fechados];
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");

  return (
    <>
      <Titulo titulo="Leads" texto="Da receção da lead à chamada, à reunião de apresentação e ao cliente fechado.">
        <Link href="/leads?novo=1#novo" className="inline-flex min-h-[44px] items-center rounded-full bg-azul px-5 text-base font-semibold text-white hover:bg-azul-escuro">Nova lead</Link>
      </Titulo>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero legenda="Leads recebidas" valor={String(total)} nota={perdidos ? `${perdidos} perdidas` : undefined} />
        <Numero legenda="Chamadas" valor={String(chamadas)} nota={`${pct(chamadas, total)} das leads`} />
        <Numero legenda="Reuniões de apresentação" valor={String(reunioes)} nota={`${pct(reunioes, chamadas)} das chamadas`} />
        <Numero legenda="Clientes fechados" valor={String(fechados)} nota={`${pct(fechados, reunioes)} das reuniões, ${pct(fechados, total)} das leads`} />
      </div>

      {searchParams.novo && (
        <section id="novo" className="scroll-mt-24 rounded-3xl border border-linha bg-white p-5" aria-label="Nova lead">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-tinta">Nova lead</h2>
            <Link href="/leads" className="text-sm font-semibold text-secundario hover:text-tinta">Fechar</Link>
          </div>
          <Formulario acao={criarLead} botao="Guardar lead">
            <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
              <div>
                <label htmlFor="l-nome" className={rotulo}>Nome</label>
                <input id="l-nome" name="nome" required className={campo} />
              </div>
              <div>
                <label htmlFor="l-empresa" className={rotulo}>Agência ou empresa</label>
                <input id="l-empresa" name="empresa" className={campo} />
              </div>
              <div>
                <label htmlFor="l-email" className={rotulo}>Email</label>
                <input id="l-email" name="email" type="email" className={campo} />
              </div>
              <div>
                <label htmlFor="l-tel" className={rotulo}>Telemóvel</label>
                <input id="l-tel" name="telemovel" inputMode="tel" className={campo} />
              </div>
              <div>
                <label htmlFor="l-canal" className={rotulo}>De onde veio</label>
                <select id="l-canal" name="canal" defaultValue="outbound" className={campo}>
                  {Object.entries(ROTULO_CANAL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>
          </Formulario>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        {ETAPAS.map((e) => {
          const doEstagio = leads.filter((l) => e.estados.includes(l.estado));
          return (
            <Cartao key={e.chave} titulo={`${e.texto} (${doEstagio.length})`}>
              {doEstagio.length ? (
                <ul className="divide-y divide-linha">
                  {doEstagio.map((l) => (
                    <li key={l.id} className="flex items-center gap-2 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-medium text-tinta">{l.nome}</p>
                        <p className="truncate text-sm text-secundario">{[l.empresa, data(l.criado_em.slice(0, 10))].filter(Boolean).join(" · ")}</p>
                      </div>
                      {e.seguinte && (
                        <form action={mudarEtapa}>
                          <input type="hidden" name="id" value={l.id} />
                          <input type="hidden" name="estado" value={e.seguinte} />
                          <button className="min-h-[44px] rounded-full px-3 text-sm font-semibold text-azul hover:bg-azul-suave">{e.botao}</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio texto="Nenhuma por aqui." />
              )}
            </Cartao>
          );
        })}
      </div>

      <Cartao titulo="Funil">
        <ol className="space-y-3">
          {ETAPAS.map((e, i) => (
            <li key={e.chave}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-base">
                <span className="font-medium text-tinta">{e.texto}</span>
                <span className="text-secundario">
                  <span className="numero font-semibold text-tinta">{niveis[i]}</span>
                  {i > 0 && <span className="ml-2 text-sm">({pct(niveis[i], niveis[i - 1])} da etapa anterior)</span>}
                </span>
              </div>
              <div className="h-8 overflow-hidden rounded-xl bg-black/5">
                <div className="h-full rounded-xl bg-azul" style={{ width: `${niveis[0] ? Math.max(niveis[i] ? 3 : 0, (niveis[i] / niveis[0]) * 100) : 0}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </Cartao>
    </>
  );
}
