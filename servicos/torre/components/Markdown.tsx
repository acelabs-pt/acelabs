import { lerLinha, lerMarkdown } from "@/lib/markdown";

function Linha({ s }: { s: string }) {
  return (
    <>
      {lerLinha(s).map((p, i) =>
        p.tipo === "negrito" ? (
          <strong key={i} className="font-semibold text-tinta">{p.texto}</strong>
        ) : p.tipo === "codigo" ? (
          <code key={i} className="rounded bg-black/5 px-1 py-0.5 text-[0.9em]">{p.texto}</code>
        ) : p.tipo === "ligacao" ? (
          <a key={i} href={p.href} className="font-medium text-azul underline-offset-2 hover:underline" {...(p.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {p.texto}
          </a>
        ) : (
          <span key={i}>{p.texto}</span>
        ),
      )}
    </>
  );
}

/** Texto do plano comercial (markdown mínimo, lib/markdown.ts), com o aspeto da Torre. */
export default function Markdown({ texto }: { texto: string }) {
  return (
    <div className="space-y-4 text-base leading-relaxed text-tinta/90">
      {lerMarkdown(texto).map((b, i) => {
        if (b.tipo === "titulo")
          return b.nivel === 1 ? (
            <h2 key={i} id={b.id} className="scroll-mt-24 pt-2 text-2xl font-bold tracking-tight text-tinta">{b.texto}</h2>
          ) : b.nivel === 2 ? (
            <h3 key={i} id={b.id} className="scroll-mt-24 border-t border-linha pt-6 text-xl font-semibold tracking-tight text-tinta">{b.texto}</h3>
          ) : (
            <h4 key={i} id={b.id} className="scroll-mt-24 pt-1 text-base font-semibold text-tinta">{b.texto}</h4>
          );
        if (b.tipo === "paragrafo") return <p key={i}><Linha s={b.texto} /></p>;
        if (b.tipo === "destaque")
          return (
            <p key={i} className="rounded-2xl bg-azul-suave px-4 py-3 text-tinta">
              <Linha s={b.texto} />
            </p>
          );
        if (b.tipo === "lista") {
          const Tag = b.ordenada ? "ol" : "ul";
          return (
            <Tag key={i} start={b.inicio} className={`space-y-1.5 pl-5 ${b.ordenada ? "list-decimal" : "list-disc"} marker:text-secundario`}>
              {b.itens.map((t, j) => (
                <li key={j}>
                  <Linha s={t} />
                  {b.sub?.[j]?.length ? (
                    <ul className="mt-1.5 list-[circle] space-y-1 pl-5 marker:text-secundario">
                      {b.sub[j].map((x, k) => (
                        <li key={k}><Linha s={x} /></li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <div key={i} className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-linha">
                  {b.cabecalho.map((c, j) => (
                    <th key={j} scope="col" className="py-2 pr-4 font-semibold text-secundario"><Linha s={c} /></th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {b.linhas.map((l, j) => (
                  <tr key={j}>
                    {l.map((c, k) => (
                      <td key={k} className="py-2 pr-4 align-top"><Linha s={c} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
