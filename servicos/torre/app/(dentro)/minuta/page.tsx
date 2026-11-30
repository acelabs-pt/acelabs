import { readFile } from "node:fs/promises";
import path from "node:path";
import { exigirSocio } from "@/lib/sessao";
import { Cartao, Titulo } from "@/components/ui";

// Texto simples do ficheiro content/minuta-contrato-cockpit.md: títulos (#), negrito (**), linhas e separadores.
function Linha({ t }: { t: string }) {
  const partes = t.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {partes.map((x, i) => (x.startsWith("**") && x.endsWith("**") ? <strong key={i}>{x.slice(2, -2)}</strong> : <span key={i}>{x}</span>))}
    </>
  );
}

export default async function Minuta() {
  await exigirSocio();
  const texto = await readFile(path.join(process.cwd(), "content", "minuta-contrato-cockpit.md"), "utf8");
  // Junta as linhas seguidas de um parágrafo.
  const blocos = texto.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);

  return (
    <>
      <Titulo titulo="Minuta do contrato Cockpit" texto="Rascunho do contrato de subscrição. Os campos entre [colchetes] por preencher; rever com um advogado antes de assinar." />
      <Cartao>
        <article className="max-w-3xl space-y-3 text-base leading-relaxed text-tinta">
          {blocos.map((b, i) => {
            if (/^-{3,}$/.test(b)) return <hr key={i} className="border-linha" />;
            const h = b.match(/^(#{1,4})\s+([\s\S]*)$/);
            if (h) {
              const nivel = h[1].length;
              const cls = nivel === 1 ? "pt-2 text-xl font-bold" : nivel === 2 ? "pt-3 text-lg font-bold" : "pt-2 text-base font-semibold";
              return <p key={i} className={cls}><Linha t={h[2].replace(/\n/g, " ")} /></p>;
            }
            return <p key={i}><Linha t={b.replace(/\n/g, " ")} /></p>;
          })}
        </article>
      </Cartao>
    </>
  );
}
