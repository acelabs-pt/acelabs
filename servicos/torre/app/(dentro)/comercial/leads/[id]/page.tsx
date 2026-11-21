import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirSocio } from "@/lib/sessao";
import { euros } from "@/lib/dinheiro";
import { data, hojeLisboa } from "@/lib/texto";
import { ETAPAS, ROTULO_CANAL, ROTULO_ESTADO_LEAD, ROTULO_SEGMENTO, atrasado, lerPressupostos, preencherMensagem, type EstadoLead, type Lead } from "@/lib/comercial";
import { ROTULO_PRODUTO, type Socio } from "@/lib/tipos";
import { apagarLead, guardarLead, mudarEtapa, passarACliente } from "@/app/acoes-comercial";
import { Formulario } from "@/components/Formulario";
import CamposLead from "@/components/CamposLead";
import Copiar from "@/components/Copiar";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import { Cartao, Etiqueta, Titulo, botaoPrimario } from "@/components/ui";

/** wa.me só aceita o número com indicativo e sem símbolos; os de 9 algarismos são portugueses. */
function whatsapp(tel: string | null, texto: string): string | null {
  const d = (tel ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length < 9) return null;
  return `https://wa.me/${d.length === 9 ? `351${d}` : d}?text=${encodeURIComponent(texto)}`;
}

export default async function FichaLead({ params }: { params: { id: string } }) {
  const { s, socio } = await exigirSocio();
  const [{ data: l }, { data: socios }, { data: plano }] = await Promise.all([
    s.from("leads").select("*").eq("id", params.id).maybeSingle(),
    s.from("socios").select("*").eq("ativo", true).order("nome"),
    s.from("plano_comercial").select("pressupostos").eq("id", 1).maybeSingle(),
  ]);
  if (!l) notFound();
  const lead = l as Lead;
  const hoje = hojeLisboa();
  const p = lerPressupostos(plano?.pressupostos, hoje.slice(0, 7));
  const tarde = atrasado(lead, hoje);
  const marcas: [string, string | null][] = [
    ["Entrou", lead.criado_em.slice(0, 10)],
    ["Contactado", lead.contactado_em],
    ["Conversa", lead.conversa_em],
    ["Proposta", lead.proposta_em],
    [lead.estado === "perdido" ? "Perdido" : "Ganho", lead.fechado_em],
  ];

  return (
    <>
      <div>
        <Link href="/comercial" className="text-sm font-semibold text-azul">← Funil</Link>
      </div>
      <Titulo titulo={lead.nome} texto={[lead.cargo, lead.empresa, lead.localidade].filter(Boolean).join(" · ") || ROTULO_SEGMENTO[lead.segmento]}>
        <Etiqueta cor={ROTULO_ESTADO_LEAD[lead.estado].cor}>{ROTULO_ESTADO_LEAD[lead.estado].texto}</Etiqueta>
      </Titulo>

      <Cartao titulo="Etapa">
        <div className="flex flex-wrap gap-2">
          {([...ETAPAS, "perdido"] as EstadoLead[]).map((e) => (
            <form key={e} action={mudarEtapa}>
              <input type="hidden" name="id" value={lead.id} />
              <input type="hidden" name="estado" value={e} />
              <button
                type="submit"
                aria-pressed={lead.estado === e}
                className={`min-h-[40px] rounded-full px-4 text-sm font-semibold ${lead.estado === e ? "bg-azul text-white" : "border border-linha bg-white text-tinta hover:bg-black/5"}`}
              >
                {ROTULO_ESTADO_LEAD[e].texto}
              </button>
            </form>
          ))}
        </div>
        <ol className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-secundario">
          {marcas.map(([k, v]) => (
            <li key={k}>
              {k}: <span className="numero font-medium text-tinta">{v ? data(v) : "-"}</span>
            </li>
          ))}
        </ol>
        {lead.estado === "ganho" && (
          <div className="mt-4 rounded-2xl bg-verde-suave px-4 py-3">
            {lead.entidade_id ? (
              <p className="text-base text-tinta">
                Já é cliente. <Link href={`/contactos/${lead.entidade_id}`} className="font-semibold text-azul">Abrir a ficha de cliente</Link>
              </p>
            ) : (
              <form action={passarACliente} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={lead.id} />
                <p className="min-w-0 flex-1 text-base text-tinta">
                  Ganho. Cria a ficha de cliente e o contrato ativo ({ROTULO_PRODUTO[lead.produto]}, {euros(lead.valor_mensal)} por mês{lead.valor_setup ? ` e ${euros(lead.valor_setup)} de arranque` : ""}), para a mensalidade contar no MRR e na tesouraria.
                </p>
                <button type="submit" className={botaoPrimario}>Passar a cliente</button>
              </form>
            )}
          </div>
        )}
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao titulo="Resumo" className="lg:col-span-1">
          <dl className="space-y-2 text-sm">
            {[
              ["Próximo passo", lead.proximo_passo ? `${lead.proximo_passo}${lead.proximo_em ? `, ${data(lead.proximo_em)}` : ""}` : lead.estado === "ganho" || lead.estado === "perdido" ? "-" : "Sem próximo passo"],
              ["Produto", ROTULO_PRODUTO[lead.produto]],
              ["De onde veio", ROTULO_CANAL[lead.canal]],
              ["Valor", `${euros(lead.valor_mensal)}/mês${lead.valor_setup ? ` + ${euros(lead.valor_setup)}` : ""}`],
              ["Utilizadores", String(lead.utilizadores)],
              ["Contacto", [lead.telemovel, lead.email].filter(Boolean).join(" · ") || "-"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-secundario">{k}</dt>
                <dd className={`text-right ${k === "Próximo passo" && tarde ? "font-semibold text-ambar-texto" : "text-tinta"}`}>{v}</dd>
              </div>
            ))}
          </dl>
        </Cartao>

        <Cartao titulo="Mensagens para este lead" className="lg:col-span-2">
          {p.mensagens.length ? (
            <ul className="space-y-3">
              {p.mensagens.map((m, i) => {
                const t = preencherMensagem(m.texto, lead);
                const wa = whatsapp(lead.telemovel, t);
                return (
                  <li key={i} className="rounded-2xl border border-linha p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-tinta">
                        {m.titulo}
                        {m.canal && <span className="font-normal text-secundario"> · {m.canal}</span>}
                      </p>
                      <span className="flex flex-wrap gap-2">
                        <Copiar texto={t} />
                        {wa && (
                          <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center rounded-full border border-linha bg-white px-4 text-sm font-semibold text-tinta hover:bg-black/5">
                            WhatsApp
                          </a>
                        )}
                      </span>
                    </div>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-sm text-secundario">Ver o texto</summary>
                      <p className="mt-2 whitespace-pre-line text-sm text-tinta">{t}</p>
                    </details>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-secundario">
              Sem mensagens prontas. <Link href="/comercial?ver=plano" className="font-semibold text-azul">Acrescentar no Plano</Link>
            </p>
          )}
        </Cartao>
      </div>

      <Cartao titulo="Dados do lead">
        <Formulario acao={guardarLead} botao="Guardar" limpar={false}>
          <CamposLead l={lead} socios={(socios ?? []) as Socio[]} socioAtual={socio.id} />
        </Formulario>
      </Cartao>

      <form action={apagarLead} className="flex justify-end">
        <input type="hidden" name="id" value={lead.id} />
        <BotaoConfirmar texto="Apagar este lead" pergunta={`Apagar o lead ${lead.nome}? Não se desfaz.`} />
      </form>
    </>
  );
}
