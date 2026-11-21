// Markdown mínimo para o texto do plano comercial: títulos (#, ##, ###), parágrafos, listas (- e 1.), destaques (>),
// tabelas com | e, dentro das linhas, **negrito**, `código` e [ligações](https://...). Nunca gera HTML em texto: o
// componente Markdown.tsx monta elementos React, por isso nada do que se escreve no plano corre como código.

export type Bloco =
  | { tipo: "titulo"; nivel: 1 | 2 | 3; texto: string; id: string }
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "lista"; ordenada: boolean; itens: string[]; inicio?: number; sub?: string[][] }
  | { tipo: "destaque"; texto: string }
  | { tipo: "tabela"; cabecalho: string[]; linhas: string[][] };

export type Pedaco = { tipo: "texto" | "negrito" | "codigo"; texto: string } | { tipo: "ligacao"; texto: string; href: string };

const celulas = (l: string) =>
  l
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

export function ancora(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function lerMarkdown(md: string): Bloco[] {
  const linhas = md.replace(/\r\n?/g, "\n").split("\n");
  const r: Bloco[] = [];
  let i = 0;
  while (i < linhas.length) {
    const l = linhas[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    const t = l.match(/^(#{1,3})\s+(.*)$/);
    if (t) {
      const texto = t[2].trim();
      r.push({ tipo: "titulo", nivel: t[1].length as 1 | 2 | 3, texto, id: ancora(texto) });
      i++;
      continue;
    }
    if (/^\s*\|/.test(l) && i + 1 < linhas.length && /^\s*\|?\s*:?-{2,}/.test(linhas[i + 1])) {
      const cabecalho = celulas(l);
      i += 2;
      const corpo: string[][] = [];
      while (i < linhas.length && /^\s*\|/.test(linhas[i])) corpo.push(celulas(linhas[i++]));
      r.push({ tipo: "tabela", cabecalho, linhas: corpo });
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordenada = /^\s*\d+\./.test(l);
      const inicio = ordenada ? Number(l.match(/^\s*(\d+)\./)![1]) : 1;
      const itens: string[] = [];
      const sub: string[][] = [];
      const marcador = /^\s*([-*]|\d+\.)\s+/;
      while (i < linhas.length && marcador.test(linhas[i])) {
        itens.push(linhas[i].replace(marcador, "").trim());
        sub.push([]);
        i++;
        while (i < linhas.length && /^\s{2,}\S/.test(linhas[i])) {
          // Indentado com marcador: sublista do item; sem marcador: continua o texto do último.
          if (marcador.test(linhas[i])) sub[sub.length - 1].push(linhas[i++].replace(marcador, "").trim());
          else if (sub[sub.length - 1].length) sub[sub.length - 1][sub[sub.length - 1].length - 1] += " " + linhas[i++].trim();
          else itens[itens.length - 1] += " " + linhas[i++].trim();
        }
      }
      r.push({ tipo: "lista", ordenada, itens, ...(inicio !== 1 ? { inicio } : {}), ...(sub.some((x) => x.length) ? { sub } : {}) });
      continue;
    }
    if (/^>\s?/.test(l)) {
      const partes: string[] = [];
      while (i < linhas.length && /^>\s?/.test(linhas[i])) partes.push(linhas[i++].replace(/^>\s?/, "").trim());
      r.push({ tipo: "destaque", texto: partes.join(" ") });
      continue;
    }
    const partes: string[] = [];
    while (i < linhas.length && linhas[i].trim() && !/^(#{1,3})\s|^>|^\s*([-*]|\d+\.)\s+|^\s*\|/.test(linhas[i])) partes.push(linhas[i++].trim());
    r.push({ tipo: "paragrafo", texto: partes.join(" ") });
  }
  return r;
}

/** Negrito, código e ligações dentro de uma linha. Só aceita ligações http(s), mailto e âncoras (#...). */
export function lerLinha(s: string): Pedaco[] {
  const r: Pedaco[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let ult = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > ult) r.push({ tipo: "texto", texto: s.slice(ult, m.index) });
    if (m[1] !== undefined) r.push({ tipo: "negrito", texto: m[1] });
    else if (m[2] !== undefined) r.push({ tipo: "codigo", texto: m[2] });
    else if (/^(https?:\/\/|mailto:|#)/i.test(m[4])) r.push({ tipo: "ligacao", texto: m[3], href: m[4] });
    else r.push({ tipo: "texto", texto: m[3] });
    ult = re.lastIndex;
  }
  if (ult < s.length) r.push({ tipo: "texto", texto: s.slice(ult) });
  return r;
}
