// Carrega o plano comercial (pressupostos do simulador, texto e mensagens) para a Torre.
// Uso: npm run plano               (lê business-center/plano-comercial/plano.json, fora do git)
//      npm run plano -- --validar  (só confere o ficheiro, sem ligar à base de dados)
//      npm run plano -- --substituir  (substitui o texto mesmo que tenha sido editado na Torre)
// O repositório é público: preços, custos e o texto do plano ficam só nesse ficheiro e na base de dados.
// Precisa de NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { lerPressupostos, somaFixos, somaInvestimento } from "../lib/comercial";

const FICHEIRO = path.join(__dirname, "..", "..", "..", "business-center", "plano-comercial", "plano.json");

async function main() {
  const validar = process.argv.includes("--validar");
  const substituir = process.argv.includes("--substituir");
  if (!existsSync(FICHEIRO)) {
    console.error(`Não encontrei ${FICHEIRO}.`);
    process.exit(1);
  }
  const bruto = JSON.parse(readFileSync(FICHEIRO, "utf8")) as { pressupostos: unknown; texto?: string; textoFicheiro?: string };
  let texto = bruto.texto ?? "";
  // O texto pode vir num .md ao lado (mais fácil de editar): "textoFicheiro": "plano.md".
  if (bruto.textoFicheiro) texto = readFileSync(path.join(path.dirname(FICHEIRO), bruto.textoFicheiro), "utf8");
  const p = lerPressupostos(bruto.pressupostos, "2026-12");
  const problemas: string[] = [];
  if (/—/.test(texto) || /—/.test(JSON.stringify(bruto.pressupostos))) problemas.push("Tem travessões (—): usar hífen.");
  if (!p.custosFixos.length) problemas.push("Sem custos fixos.");
  if (!p.precos.cockpit.mensal) problemas.push("Sem preço do Cockpit.");
  console.log(`Plano de ${p.inicio}: ${p.custosFixos.length} custos fixos (${(somaFixos(p) / 100).toFixed(2)} EUR/mês), ${p.investimento.length} canais (${(somaInvestimento(p) / 100).toFixed(2)} EUR/mês), ${p.mensagens.length} mensagens, texto com ${texto.length} caracteres.`);
  if (problemas.length) {
    console.error(problemas.map((x) => `  - ${x}`).join("\n"));
    process.exit(1);
  }
  if (validar) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) {
    console.error("Falta NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY no .env.local.");
    process.exit(1);
  }
  const s = createClient(url, chave, { auth: { persistSession: false } });
  const { data: atual, error: e1 } = await s.from("plano_comercial").select("texto, pressupostos").eq("id", 1).maybeSingle();
  if (e1) {
    console.error(`${e1.message}\nCorreu o npm run schema?`);
    process.exit(1);
  }
  // Não deitar fora o que se editou na Torre: se o texto lá for diferente, só com --substituir.
  const textoTorre = (atual?.texto as string | undefined) ?? "";
  const manterTexto = textoTorre.trim() && textoTorre !== texto && !substituir;
  const { error } = await s.from("plano_comercial").upsert({ id: 1, pressupostos: p, ...(manterTexto ? {} : { texto }), atualizado_em: new Date().toISOString() });
  if (error) {
    console.error(error.message);
    process.exit(1);
  }
  console.log(manterTexto ? "Pressupostos e mensagens carregados. O texto na Torre foi editado lá e ficou como estava (usa --substituir para o trocar)." : "Plano carregado na Torre.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
