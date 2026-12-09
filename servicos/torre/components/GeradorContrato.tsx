"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { campo, rotulo, botaoPrimario } from "@/components/ui";

// Gerador do contrato de subscrição do Cockpit: o texto vem de content/minuta-contrato-cockpit.md, com os campos do
// cliente escritos como {{campo}}. O formulário preenche-os e o contrato aparece ao lado; o que falta fica realçado a
// âmbar. "Imprimir / guardar PDF" imprime só o contrato (uma cópia posta diretamente no body, ver globals.css).
// A Cláusula 13.ª (garantia de satisfação) é opcional: sem ela, as cláusulas seguintes passam a 13.ª a 17.ª e as
// remissões ({{n13}} a {{n17}}) acompanham.
// Os planos e preços são os da apresentação comercial (content/proposta-comercial.html): ao mudar lá, mudar aqui.

type Cliente = { id: string; nome: string; nif: string | null; email: string | null };
type Campo = { k: string; t: string; dica?: string; largo?: boolean };

const IMPLEMENTACAO = 350; // EUR por consultor
const PLANOS = {
  trimestral: { meses: "3", mensal: 170, extenso: "cento e setenta euros" },
  semestral: { meses: "6", mensal: 130, extenso: "cento e trinta euros" },
  anual: { meses: "12", mensal: 100, extenso: "cem euros" },
} as const;
type Plano = keyof typeof PLANOS;
const euro = (n: number) => n.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Calculados a partir do número de utilizadores: não contam como campos por preencher.
const CALCULADOS = ["implementacao_total", "mensal_total"];

const GRUPOS: { titulo: string; campos: Campo[] }[] = [
  {
    titulo: "Cliente",
    campos: [
      { k: "cliente_denominacao", t: "Denominação", largo: true },
      { k: "cliente_natureza", t: "Natureza jurídica", dica: "sociedade por quotas" },
      { k: "cliente_nipc", t: "NIPC" },
      { k: "cliente_morada", t: "Sede (morada completa)", largo: true },
      { k: "cliente_representante", t: "Representante" },
      { k: "cliente_cargo", t: "Cargo", dica: "gerente" },
      { k: "cliente_responsavel", t: "Responsável do cliente" },
      { k: "cliente_telefone", t: "Telefone do cliente" },
      { k: "cliente_email", t: "Email do cliente" },
      { k: "cliente_email_faturacao", t: "Email de faturação" },
    ],
  },
  {
    titulo: "Condições",
    campos: [
      { k: "utilizadores", t: "Utilizadores (consultores)" },
      { k: "data_ativacao", t: "Data de ativação" },
    ],
  },
  {
    titulo: "Assinatura",
    campos: [
      { k: "local", t: "Local" },
      { k: "data", t: "Data" },
      { k: "foro", t: "Foro (comarca)" },
    ],
  },
  {
    titulo: "Contactos da Ace Labs",
    campos: [
      { k: "ace_responsavel", t: "Responsável na Ace Labs" },
      { k: "ace_telefone", t: "Telefone da Ace Labs" },
      { k: "ace_email", t: "Email da Ace Labs" },
      { k: "suporte_email", t: "Email de suporte" },
      { k: "suporte_telefone", t: "Telefone de suporte" },
    ],
  },
];

const ROTULOS: Record<string, string> = Object.fromEntries(GRUPOS.flatMap((g) => g.campos.map((c) => [c.k, c.t])));
ROTULOS.garantia_valor = "Valor a reembolsar";
ROTULOS.implementacao_total = "total";
ROTULOS.mensal_total = "total";

type Valores = Record<string, string>;

// Texto inline: {{campo}}, **negrito** e *itálico*.
function Inline({ t, v }: { t: string; v: Valores }) {
  const partes = t.split(/(\{\{\w+\}\}|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).filter(Boolean);
  return (
    <>
      {partes.map((p, i) => {
        const c = p.match(/^\{\{(\w+)\}\}$/);
        if (c) {
          const valor = (v[c[1]] ?? "").trim();
          return valor ? (
            <Fragment key={i}>{valor}</Fragment>
          ) : (
            <mark key={i} className="rounded bg-[#fff4e5] px-1 text-[#9a5b00]">[{ROTULOS[c[1]] ?? c[1]}]</mark>
          );
        }
        if (p.startsWith("**") && p.endsWith("**")) return <strong key={i}><Inline t={p.slice(2, -2)} v={v} /></strong>;
        if (p.length > 2 && p.startsWith("*") && p.endsWith("*")) return <em key={i}><Inline t={p.slice(1, -1)} v={v} /></em>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

type Bloco =
  | { tipo: "h"; nivel: number; texto: string }
  | { tipo: "p"; texto: string }
  | { tipo: "hr" }
  | { tipo: "tabela"; linhas: string[][] }
  | { tipo: "lista"; itens: { texto: string; sub: string[] }[] };

// Markdown simples do modelo: títulos, parágrafos, separadores, tabelas e listas numeradas com um nível de alíneas.
function blocos(md: string): Bloco[] {
  const linhas = md.split(/\r?\n/);
  const out: Bloco[] = [];
  let i = 0;
  while (i < linhas.length) {
    const l = linhas[i];
    if (!l.trim()) { i++; continue; }
    const h = l.match(/^(#{1,3})\s+(.*)$/);
    if (h) { out.push({ tipo: "h", nivel: h[1].length, texto: h[2] }); i++; continue; }
    if (/^-{3,}$/.test(l.trim())) { out.push({ tipo: "hr" }); i++; continue; }
    if (l.trimStart().startsWith("|")) {
      const rows: string[][] = [];
      while (i < linhas.length && linhas[i].trimStart().startsWith("|")) {
        const cells = linhas[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      out.push({ tipo: "tabela", linhas: rows });
      continue;
    }
    if (/^\d+\.\s/.test(l)) {
      const itens: { texto: string; sub: string[] }[] = [];
      while (i < linhas.length && /^( {4})?\d+\.\s/.test(linhas[i])) {
        const s = linhas[i].match(/^ {4}\d+\.\s+(.*)$/);
        if (s && itens.length) itens[itens.length - 1].sub.push(s[1]);
        else itens.push({ texto: linhas[i].replace(/^\d+\.\s+/, ""), sub: [] });
        i++;
      }
      out.push({ tipo: "lista", itens });
      continue;
    }
    const par: string[] = [];
    while (i < linhas.length && linhas[i].trim() && !/^(#{1,3}\s|\||\d+\.\s|-{3,}$)/.test(linhas[i].trimStart())) par.push(linhas[i++].trim());
    out.push({ tipo: "p", texto: par.join(" ") });
  }
  return out;
}

const ALINEA = "abcdefghij";

function Documento({ md, v }: { md: string; v: Valores }) {
  const bs = useMemo(() => blocos(md), [md]);
  return (
    <div className="contrato-texto space-y-3 text-base leading-relaxed text-tinta">
      {bs.map((b, i) => {
        if (b.tipo === "h")
          return b.nivel === 1 ? (
            <h1 key={i} className="contrato-h1 pb-2 text-center text-2xl font-bold">{b.texto}</h1>
          ) : (
            <h2 key={i} className="contrato-titulo pt-4 text-lg font-bold"><Inline t={b.texto} v={v} /></h2>
          );
        if (b.tipo === "hr") return <hr key={i} className="contrato-quebra my-6 border-linha" />;
        if (b.tipo === "p") return <p key={i} className="text-justify"><Inline t={b.texto} v={v} /></p>;
        if (b.tipo === "tabela")
          return (
            <table key={i} className="contrato-tabela w-full border-collapse text-sm">
              <tbody>
                {b.linhas.map((r, j) => (
                  <tr key={j} className={j === 0 && r.some((c) => c) ? "font-semibold" : ""}>
                    {r.map((c, k) => (
                      <td key={k} className="border border-black/15 px-2 py-1.5 align-top"><Inline t={c} v={v} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        return (
          <div key={i} className="space-y-2">
            {b.itens.map((it, j) => (
              <div key={j}>
                <div className="grid grid-cols-[1.75rem_1fr]">
                  <span>{j + 1}.</span>
                  <p className="text-justify"><Inline t={it.texto} v={v} /></p>
                </div>
                {it.sub.length > 0 && (
                  <div className="mt-1 space-y-1 pl-7">
                    {it.sub.map((s, k) => (
                      <div key={k} className="grid grid-cols-[1.75rem_1fr]">
                        <span>{ALINEA[k]})</span>
                        <p className="text-justify"><Inline t={s} v={v} /></p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export default function GeradorContrato({ modelo, clientes, hoje }: { modelo: string; clientes: Cliente[]; hoje: string }) {
  const [v, setV] = useState<Valores>({
    cliente_natureza: "sociedade por quotas",
    cliente_cargo: "gerente",
    utilizadores: "1",
    local: "Fafe",
    data: hoje,
    foro: "Braga",
    garantia_valor: "o preço da Implementação",
    ace_responsavel: "Pedro Roque",
    ace_email: "pedro@acelabs.pt",
  });
  const [garantia, setGarantia] = useState(true);
  const [plano, setPlano] = useState<Plano>("anual");
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);

  const muda = (k: string, x: string) => setV((a) => ({ ...a, [k]: x }));

  const md = useMemo(() => {
    let t = garantia
      ? modelo.replace(/^<!-- \/?garantia -->\s*$/gm, "")
      : modelo.replace(/<!-- garantia -->[\s\S]*?<!-- \/garantia -->/, "");
    const base = garantia ? 14 : 13;
    for (let n = 13; n <= 17; n++) t = t.split(`{{n${n}}}`).join(String(base + n - 13));
    return t;
  }, [modelo, garantia]);

  // O que vem do plano escolhido e do número de utilizadores junta-se ao que foi escrito no formulário.
  const n = /^\d+$/.test((v.utilizadores ?? "").trim()) ? Number(v.utilizadores) : 0;
  const p = PLANOS[plano];
  const valores: Valores = {
    ...v,
    plano,
    periodo: p.meses,
    preco_mensal: euro(p.mensal),
    preco_extenso: p.extenso,
    implementacao_total: n ? euro(n * IMPLEMENTACAO) : "",
    mensal_total: n ? euro(n * p.mensal) : "",
  };

  const usados = useMemo(() => Array.from(new Set(Array.from(md.matchAll(/\{\{(\w+)\}\}/g), (m) => m[1]))), [md]);
  const faltam = usados.filter((k) => !CALCULADOS.includes(k) && !(valores[k] ?? "").trim());

  function escolherCliente(id: string) {
    const c = clientes.find((x) => x.id === id);
    if (!c) return;
    setV((a) => ({
      ...a,
      cliente_denominacao: c.nome,
      cliente_nipc: c.nif ?? a.cliente_nipc ?? "",
      cliente_email: c.email ?? a.cliente_email ?? "",
      cliente_email_faturacao: c.email ?? a.cliente_email_faturacao ?? "",
    }));
  }

  function imprimir() {
    const antes = document.title;
    // O nome do PDF sugerido pelo browser vem do título da página.
    document.title = `Contrato Cockpit - ${v.cliente_denominacao?.trim() || "cliente"}`;
    window.print();
    document.title = antes;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="space-y-5 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1">
        {clientes.length > 0 && (
          <div>
            <label className={rotulo} htmlFor="cliente-escolher">Preencher a partir de um cliente</label>
            <select id="cliente-escolher" className={campo} defaultValue="" onChange={(e) => escolherCliente(e.target.value)}>
              <option value="" disabled>Escolher cliente</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </div>
        )}

        {GRUPOS.map((g) => (
          <fieldset key={g.titulo} className="space-y-3">
            <legend className="mb-2 text-base font-semibold text-tinta">{g.titulo}</legend>
            {g.titulo === "Condições" && (
              <div>
                <label className={rotulo} htmlFor="c-plano">Plano</label>
                <select id="c-plano" className={campo} value={plano} onChange={(e) => setPlano(e.target.value as Plano)}>
                  {(Object.keys(PLANOS) as Plano[]).map((k) => (
                    <option key={k} value={k}>
                      {k.charAt(0).toUpperCase() + k.slice(1)}: {PLANOS[k].mensal} EUR por mês, {PLANOS[k].meses} meses
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              {g.campos.map((c) => (
                <div key={c.k} className={c.largo ? "col-span-2" : ""}>
                  <label className={rotulo} htmlFor={`c-${c.k}`}>{c.t}</label>
                  <input id={`c-${c.k}`} className={campo} value={v[c.k] ?? ""} placeholder={c.dica} onChange={(e) => muda(c.k, e.target.value)} />
                </div>
              ))}
            </div>
            {g.titulo === "Condições" && (
              <div className="space-y-2 rounded-xl border border-linha p-3">
                <label className="flex items-center gap-2 text-base">
                  <input type="checkbox" checked={garantia} onChange={(e) => setGarantia(e.target.checked)} className="h-4 w-4" />
                  Incluir a garantia de satisfação (12 meses)
                </label>
                {garantia && (
                  <div>
                    <label className={rotulo} htmlFor="c-garantia_valor">Valor a reembolsar</label>
                    <input id="c-garantia_valor" className={campo} value={v.garantia_valor ?? ""} onChange={(e) => muda("garantia_valor", e.target.value)} />
                  </div>
                )}
              </div>
            )}
          </fieldset>
        ))}

        <div className="space-y-2 border-t border-linha pt-4">
          <p className="text-sm text-secundario">
            {faltam.length === 0 ? "Todos os campos preenchidos." : `Faltam ${faltam.length} campo${faltam.length === 1 ? "" : "s"}, realçados no contrato.`}
          </p>
          <button type="button" onClick={imprimir} className={botaoPrimario}>Imprimir / guardar PDF</button>
          <p className="text-sm text-secundario">Rever com um advogado antes da primeira assinatura.</p>
        </div>
      </div>

      <article className="max-w-4xl rounded-2xl border border-linha bg-white p-6 shadow-sm md:p-10">
        <Documento md={md} v={valores} />
      </article>

      {montado && createPortal(
        <div id="contrato-impressao" aria-hidden="true">
          <Documento md={md} v={valores} />
        </div>,
        document.body,
      )}
    </div>
  );
}
