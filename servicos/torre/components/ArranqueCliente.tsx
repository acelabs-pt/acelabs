import Link from "next/link";
import { marcarPassoArranque, guardarMetasArranque } from "@/app/acoes";
import { euros } from "@/lib/dinheiro";
import { nomeMes } from "@/lib/texto";
import { metasCompletas, metasPorMes, passosFeitos, TOTAL_PASSOS, type Arranque, type PassoManual } from "@/lib/arranque";
import { Formulario } from "@/components/Formulario";
import { Cartao, Etiqueta, campo, rotulo } from "@/components/ui";

const PASSOS: { chave: PassoManual; titulo: string; texto: string; ligacao?: { href: string; texto: string } }[] = [
  { chave: "minuta", titulo: "Minuta do contrato", texto: "Preparar a minuta com os dados do cliente e tê-la assinada.", ligacao: { href: "/minuta", texto: "Abrir a minuta" } },
  { chave: "compradores", titulo: "Tabela de compradores", texto: "Receber a tabela de compradores preenchida e importá-la no Cockpit." },
  { chave: "proprietarios", titulo: "Tabela de proprietários", texto: "Receber a tabela de proprietários preenchida e importá-la no Cockpit." },
  { chave: "angariacoes", titulo: "Tabela de angariações", texto: "Receber a tabela de angariações preenchida e importá-la no Cockpit." },
];

const emEuros = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2).replace(".", ","));
const num = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

function Marca({ feito }: { feito: boolean }) {
  return (
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${feito ? "bg-verde text-white" : "border border-linha bg-white text-secundario"}`} aria-hidden>
      {feito ? "✓" : ""}
    </span>
  );
}

/** O que é preciso tratar depois de fechar um agente, por ordem. Cada passo marca-se à mão; o das metas conclui-se sozinho. */
export default function ArranqueCliente({ entidadeId, a }: { entidadeId: string; a: Arranque | null }) {
  const feitos = passosFeitos(a);
  const metas = metasCompletas(a);
  const pm = metasPorMes(a);
  const dec = (n: number) => n.toFixed(1).replace(".", ",");
  return (
    <Cartao titulo="Arranque do cliente" acao={<Etiqueta cor={feitos === TOTAL_PASSOS ? "verde" : "azul"}>{feitos} de {TOTAL_PASSOS} passos</Etiqueta>}>
      <ol className="divide-y divide-linha">
        {PASSOS.map((p, i) => {
          const feito = !!a?.[p.chave];
          return (
            <li key={p.chave} className="flex items-start gap-3 py-3">
              <Marca feito={feito} />
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium text-tinta">{i + 1}. {p.titulo}</p>
                <p className="text-sm text-secundario">{p.texto}</p>
                {p.ligacao && <Link href={p.ligacao.href} className="text-sm font-semibold text-azul">{p.ligacao.texto}</Link>}
              </div>
              <form action={marcarPassoArranque} className="shrink-0">
                <input type="hidden" name="entidade_id" value={entidadeId} />
                <input type="hidden" name="passo" value={p.chave} />
                <input type="hidden" name="valor" value={feito ? "0" : "1"} />
                <button className="min-h-[44px] rounded-full px-3 text-sm font-semibold text-azul hover:bg-azul-suave">{feito ? "Desfazer" : "Marcar como feito"}</button>
              </form>
            </li>
          );
        })}

        <li className="flex items-start gap-3 py-3">
          <Marca feito={metas} />
          <div className="min-w-0 flex-1">
            <p className="text-base font-medium text-tinta">5. Metas</p>
            <p className="text-sm text-secundario">Divididas só pelos meses em que o agente usa a aplicação, até dezembro. Fica feito quando tudo está preenchido.</p>
            <details className="mt-2" open={!metas}>
              <summary className="cursor-pointer text-sm font-semibold text-azul">{metas ? "Ver ou editar as metas" : "Preencher as metas"}</summary>
              <div className="mt-3">
                <Formulario acao={guardarMetasArranque} botao="Guardar metas" limpar={false}>
                  <input type="hidden" name="entidade_id" value={entidadeId} />
                  <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                    <div>
                      <label htmlFor="m-inicio" className={rotulo}>Mês em que começa a usar a aplicação</label>
                      <input id="m-inicio" name="inicio_uso" type="month" defaultValue={a?.inicio_uso?.slice(0, 7) ?? ""} className={campo} />
                    </div>
                    <div>
                      <label htmlFor="m-fat" className={rotulo}>Quanto quer faturar até ao fim do ano (€)</label>
                      <input id="m-fat" name="meta_faturacao" inputMode="decimal" defaultValue={emEuros(a?.meta_faturacao ?? null)} className={`${campo} numero`} />
                    </div>
                    <div>
                      <label htmlFor="m-ang" className={rotulo}>Angariações (meta até ao fim do ano)</label>
                      <input id="m-ang" name="meta_angariacoes" inputMode="numeric" defaultValue={num(a?.meta_angariacoes ?? null)} className={`${campo} numero`} />
                    </div>
                    <div>
                      <label htmlFor="m-reun" className={rotulo}>Reuniões de angariação, em média, para uma angariação</label>
                      <input id="m-reun" name="reunioes_por_angariacao" inputMode="decimal" defaultValue={num(a?.reunioes_por_angariacao ?? null)} className={`${campo} numero`} />
                    </div>
                    <div>
                      <label htmlFor="m-valor" className={rotulo}>Faturação: valor médio de venda dos imóveis (€)</label>
                      <input id="m-valor" name="valor_medio_venda" inputMode="decimal" defaultValue={emEuros(a?.valor_medio_venda ?? null)} className={`${campo} numero`} />
                    </div>
                    <div>
                      <label htmlFor="m-vis" className={rotulo}>Visitas que faz, em média, para cada transação</label>
                      <input id="m-vis" name="visitas_por_transacao" inputMode="decimal" defaultValue={num(a?.visitas_por_transacao ?? null)} className={`${campo} numero`} />
                    </div>
                  </div>
                </Formulario>
                {pm.meses !== null && a?.inicio_uso && (
                  <div className="mt-4 rounded-2xl bg-azul-suave p-4">
                    <p className="text-sm font-semibold text-tinta">Por mês, de {nomeMes(a.inicio_uso.slice(0, 7))} a dezembro ({pm.meses} {pm.meses === 1 ? "mês" : "meses"})</p>
                    <ul className="numero mt-2 space-y-1 text-sm text-tinta">
                      {pm.faturacaoMes !== null && <li>Faturação: {euros(Math.round(pm.faturacaoMes))}</li>}
                      {pm.angariacoesMes !== null && <li>Angariações: {dec(pm.angariacoesMes)}</li>}
                      {pm.reunioesMes !== null && <li>Reuniões de angariação: {dec(pm.reunioesMes)}</li>}
                      {pm.vendasMes !== null && <li>Vendas (a faturação a dividir pelo valor médio de venda): {dec(pm.vendasMes)}</li>}
                      {pm.visitasMes !== null && <li>Visitas: {dec(pm.visitasMes)}</li>}
                    </ul>
                  </div>
                )}
              </div>
            </details>
          </div>
        </li>
      </ol>
    </Cartao>
  );
}
