// Gera o MERCADO_SEGREDO (a palavra-passe entre o script do Gmail, o Cockpit e a base de dados) sem o mostrar.
// Fica em servicos/cockpit-app/.env.mercado.local, fora do git, junto com as outras linhas que lá estejam (ex.: a chave
// da Anthropic do Cockpit), que nunca se apagam. Correr a partir de servicos/cockpit-app:
//
//   node integracoes/mercado-segredo.mjs sql        comando SQL a correr no Supabase (só leva a impressão sha256)
//   node integracoes/mercado-segredo.mjs segredo | vercel env add MERCADO_SEGREDO production
//   node integracoes/mercado-segredo.mjs segredo | clip      para colar nas propriedades do script do Gmail
//   node integracoes/mercado-segredo.mjs trocar     gera um segredo novo no lugar do antigo; depois: sql no Supabase,
//                                                   Vercel (env rm + env add, redeploy) e propriedades do script do Gmail

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const FICHEIRO = join(dirname(fileURLToPath(import.meta.url)), "..", ".env.mercado.local");

/** Grava o segredo no ficheiro, no lugar da linha antiga, sem tocar nas outras linhas. */
function guardar(valor) {
  const linhas = existsSync(FICHEIRO) ? readFileSync(FICHEIRO, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("MERCADO_SEGREDO=")) : [];
  writeFileSync(FICHEIRO, [`MERCADO_SEGREDO=${valor}`, ...linhas].join("\n") + "\n");
  return valor;
}

function segredo() {
  if (existsSync(FICHEIRO)) {
    const m = readFileSync(FICHEIRO, "utf8").match(/^MERCADO_SEGREDO=(\S+)/m);
    if (m) return m[1];
  }
  return guardar(randomBytes(32).toString("base64url"));
}

const comando = process.argv[2];
if (comando === "sql") {
  const impressao = createHash("sha256").update(segredo(), "utf8").digest("hex");
  console.log(`insert into mercado_config (chave, valor) values ('segredo_sha256', '${impressao}')\non conflict (chave) do update set valor = excluded.valor;`);
} else if (comando === "segredo") {
  if (process.stdout.isTTY) {
    console.error("Usar com um pipe (| clip, ou | vercel env add ...): o segredo não se mostra no ecrã.");
    process.exit(1);
  }
  process.stdout.write(segredo());
} else if (comando === "trocar") {
  guardar(randomBytes(32).toString("base64url"));
  console.log("Segredo novo gravado em .env.mercado.local (o antigo deixou de lá estar). Falta, por esta ordem:");
  console.log("  1. node integracoes/mercado-segredo.mjs sql   e correr o resultado no Supabase partilhado");
  console.log("  2. vercel env rm MERCADO_SEGREDO production --yes, depois ... segredo | vercel env add MERCADO_SEGREDO production, e deploy");
  console.log("  3. propriedade MERCADO_SEGREDO do script do Gmail (... segredo | clip)");
} else {
  console.error("Comandos: sql, segredo, trocar (ver o início do ficheiro).");
  process.exit(1);
}
