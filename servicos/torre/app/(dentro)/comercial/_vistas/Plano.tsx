import Link from "next/link";
import { dataHora } from "@/lib/texto";
import { lerMarkdown } from "@/lib/markdown";
import type { Pressupostos } from "@/lib/comercial";
import { guardarMensagens, guardarTextoPlano } from "@/app/acoes-comercial";
import { Formulario } from "@/components/Formulario";
import Markdown from "@/components/Markdown";
import Copiar from "@/components/Copiar";
import { Cartao, Vazio, botaoSecundario, campo } from "@/components/ui";

export default function Plano({ texto, p, editar, atualizado }: { texto: string; p: Pressupostos; editar: boolean; atualizado: string | null }) {
  const indice = lerMarkdown(texto).filter((b): b is Extract<typeof b, { tipo: "titulo" }> => b.tipo === "titulo" && b.nivel === 2);

  if (editar)
    return (
      <Cartao titulo="Editar o plano" acao={<Link href="/comercial?ver=plano" className="text-sm font-semibold text-secundario hover:text-tinta">Cancelar</Link>}>
        <Formulario acao={guardarTextoPlano} botao="Guardar o plano" limpar={false}>
          <textarea name="texto" defaultValue={texto} rows={32} aria-label="Texto do plano" className={`${campo} font-mono text-sm leading-relaxed`} />
          <p className="text-sm text-secundario">
            Markdown simples: <code># Título</code>, <code>## Secção</code>, <code>- lista</code>, <code>&gt; destaque</code>, <code>**negrito**</code>, tabelas com <code>|</code>. Fica guardado na Torre (não vai para o
            repositório). O ficheiro em business-center é só o ponto de partida: depois de editares aqui, <code>npm run plano</code> pede confirmação antes de o substituir.
          </p>
        </Formulario>
      </Cartao>
    );

  return (
    <>
      {texto.trim() ? (
        <div className="grid gap-4 lg:grid-cols-[14rem_1fr]">
          <nav aria-label="Secções do plano" className="lg:sticky lg:top-20 lg:self-start">
            <div className="rounded-3xl border border-linha bg-white p-4">
              <p className="mb-2 text-sm font-semibold text-secundario">Secções</p>
              <ol className="space-y-1 text-sm">
                {indice.map((t) => (
                  <li key={t.id}>
                    <a href={`#${t.id}`} className="block rounded-lg px-2 py-1 text-tinta hover:bg-black/5">{t.texto}</a>
                  </li>
                ))}
              </ol>
              <div className="mt-3 border-t border-linha pt-3">
                <Link href="/comercial?ver=plano&editar=1" className={`${botaoSecundario} w-full justify-center`}>Editar o plano</Link>
                {atualizado && <p className="mt-2 text-xs text-secundario">Última alteração: {dataHora(atualizado)}</p>}
              </div>
            </div>
          </nav>
          <article className="min-w-0 rounded-3xl border border-linha bg-white p-5 sm:p-8">
            <Markdown texto={texto} />
          </article>
        </div>
      ) : (
        <Vazio texto="Ainda não há plano. Carrega-o com npm run plano (ficheiro business-center/plano-comercial/plano.json) ou escreve-o aqui." link="/comercial?ver=plano&editar=1" rotuloLink="Escrever o plano" />
      )}

      <Cartao titulo="Mensagens prontas">
        {p.mensagens.length ? (
          <ul className="space-y-4">
            {p.mensagens.map((m, i) => (
              <li key={i} className="rounded-2xl border border-linha p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-semibold text-tinta">
                    {m.titulo}
                    {m.canal && <span className="font-normal text-secundario"> · {m.canal}</span>}
                  </p>
                  <Copiar texto={m.texto} />
                </div>
                <p className="whitespace-pre-line text-sm text-secundario">{m.texto}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secundario">Sem mensagens. Acrescenta em baixo.</p>
        )}
        <p className="mt-3 text-sm text-secundario">Na ficha de cada lead as mensagens já vêm com o nome e a agência ({"{primeiro_nome}"}, {"{nome}"}, {"{empresa}"}, {"{localidade}"}).</p>
        <details className="mt-4 border-t border-linha pt-4">
          <summary className="cursor-pointer text-base font-semibold text-tinta">Editar mensagens</summary>
          <div className="mt-3">
            <Formulario acao={guardarMensagens} botao="Guardar mensagens" limpar={false}>
              {[...p.mensagens, { titulo: "", canal: "", texto: "" }].map((m, i) => (
                <div key={i} className="space-y-2 rounded-2xl border border-linha p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input name={`msg_titulo_${i}`} aria-label="Título" placeholder="Nova mensagem: título" defaultValue={m.titulo} className={campo} />
                    <input name={`msg_canal_${i}`} aria-label="Canal" placeholder="Canal (LinkedIn, Instagram, email...)" defaultValue={m.canal} className={campo} />
                  </div>
                  <textarea name={`msg_texto_${i}`} aria-label="Texto" rows={5} defaultValue={m.texto} className={campo} />
                </div>
              ))}
              <p className="text-sm text-secundario">Para tirar uma mensagem, apaga o título.</p>
            </Formulario>
          </div>
        </details>
      </Cartao>
    </>
  );
}
