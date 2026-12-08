// Estado dos Imóveis do mercado no Supabase partilhado: anúncios por portal, o que entrou hoje, sugestões por empresa e
// zonas sem alertas. Só lê. Usa a service_role do .env.demo e o segredo do .env.mercado.local (ambos fora do git).
//   node integracoes/estado-mercado.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const ler = (f) => (existsSync(join(raiz, f)) ? readFileSync(join(raiz, f), "utf8") : "");
const valor = (txt, k) => (txt.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1] ?? "").trim().replace(/^"|"$/g, "");
const demo = ler(".env.demo");
const url = valor(demo, "NEXT_PUBLIC_SUPABASE_URL");
const chave = valor(demo, "SUPABASE_SERVICE_ROLE_KEY");
if (!url || !chave) {
  console.error("Falta NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY no .env.demo.");
  process.exit(1);
}
const sb = createClient(url, chave, { auth: { persistSession: false } });
const hoje = new Date().toISOString().slice(0, 10);
const contar = (lista, f) => Object.entries(lista.reduce((m, x) => ((m[f(x)] = (m[f(x)] ?? 0) + 1), m), {})).map(([k, n]) => `${k} ${n}`).join(", ") || "-";

const [{ data: anuncios, error: e1 }, { data: sugestoes, error: e2 }, { data: empresas }] = await Promise.all([
  sb.from("imoveis_mercado").select("portal, ativo, primeiro_visto, ultimo_visto, preco_anterior").limit(20000),
  sb.from("sugestoes_mercado").select("estado, nota, created_at, empresa_id").limit(20000),
  sb.from("empresas").select("id, codigo"),
]);
if (e1 || e2) {
  console.error("Erro a ler:", (e1 ?? e2).message);
  process.exit(1);
}
const codigo = new Map((empresas ?? []).map((e) => [e.id, e.codigo]));
const ativos = anuncios.filter((a) => a.ativo);
const ultimo = anuncios.map((a) => a.ultimo_visto).sort().at(-1) ?? "nunca";

console.log(`Imóveis do mercado (${url.replace(/^https:\/\/|\.supabase\.co.*$/g, "")}), ${new Date().toLocaleString("pt-PT")}`);
console.log(`Anúncios: ${ativos.length} ativos de ${anuncios.length} | entraram hoje: ${anuncios.filter((a) => a.primeiro_visto === hoje).length} | vistos num alerta hoje: ${anuncios.filter((a) => a.ultimo_visto === hoje).length} | último alerta: ${ultimo}`);
console.log(`  por portal (ativos): ${contar(ativos, (a) => a.portal)}`);
console.log(`  com descida de preço: ${anuncios.filter((a) => a.preco_anterior).length}`);
console.log(`Sugestões: ${sugestoes.length} (${contar(sugestoes, (s) => s.estado)}) | criadas hoje: ${sugestoes.filter((s) => s.created_at.startsWith(hoje)).length} | com nota da IA: ${sugestoes.filter((s) => s.nota != null).length}`);
console.log(`  por empresa: ${contar(sugestoes, (s) => codigo.get(s.empresa_id) ?? "?")}`);

const segredo = valor(ler(".env.mercado.local"), "MERCADO_SEGREDO");
if (segredo) {
  const { data: zonas, error } = await sb.rpc("mercado_zonas_sem_alertas", { p_segredo: segredo });
  if (error) console.log(`Zonas sem alertas: erro (${error.message})`);
  else console.log(`Zonas sem alertas há 14 dias: ${zonas.length}${zonas.length ? ` (${zonas.map((z) => `${z.concelho ?? z.distrito + ", distrito"} ${z.compradores}`).join(", ")})` : ""}`);
}
