// Gera o MERCADO_SEGREDO (a palavra-passe entre o script do Gmail, o Cockpit e a base de dados) sem o mostrar.
// Fica em servicos/cockpit-app/.env.mercado.local, fora do git. Correr a partir de servicos/cockpit-app:
//
//   node integracoes/mercado-segredo.mjs sql        comando SQL a correr no Supabase (só leva a impressão sha256)
//   node integracoes/mercado-segredo.mjs segredo | vercel env add MERCADO_SEGREDO production
//   node integracoes/mercado-segredo.mjs segredo | clip      para colar nas propriedades do script do Gmail

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const FICHEIRO = join(dirname(fileURLToPath(import.meta.url)), "..", ".env.mercado.local");

function segredo() {
  if (existsSync(FICHEIRO)) {
    const m = readFileSync(FICHEIRO, "utf8").match(/^MERCADO_SEGREDO=(\S+)/m);
    if (m) return m[1];
  }
  const novo = randomBytes(32).toString("base64url");
  writeFileSync(FICHEIRO, `MERCADO_SEGREDO=${novo}\n`);
  return novo;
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
} else {
  console.error("Comandos: sql, segredo (ver o início do ficheiro).");
  process.exit(1);
}
