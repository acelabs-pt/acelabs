// Corre o Cockpit challenger 100% local: Supabase falso em memória + carteira fictícia + Next.
//   node local/arrancar.mjs          (next dev na porta 3011)
//   node local/arrancar.mjs start    (build já feito em .next-build: next start, para medir)
//   PORTA=3001 node local/arrancar.mjs
// Entrar com demo@exemplo.pt / cockpit-local-123
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ANON, EMAIL, PASSWORD, SERVICO, URL_LOCAL, arrancar } from "./supabase-local.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const porta = process.env.PORTA || "3011";
const modo = process.argv[2] || "dev"; // dev | build | start

// Segredo da recolha dos imóveis do mercado (só local): o Next recebe-o e a base guarda o resumo sha256.
const SEGREDO_MERCADO = process.env.MERCADO_SEGREDO || "segredo-local-do-mercado-sem-valor-123";
const env = {
  ...process.env,
  MERCADO_SEGREDO: SEGREDO_MERCADO,
  NEXT_PUBLIC_SUPABASE_URL: URL_LOCAL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON,
  SUPABASE_SERVICE_ROLE_KEY: SERVICO,
  DEMO_PERMITIDO_EM: "127",
  NEXT_TELEMETRY_DISABLED: "1",
};
const next = path.join(path.dirname(require.resolve("next/package.json")), "dist", "bin", "next");
const tsx = path.join(path.dirname(require.resolve("tsx/package.json")), "dist", "cli.mjs");
const correr = (args, extra = {}) => spawn(process.execPath, args, { cwd: raiz, env: { ...env, ...extra }, stdio: "inherit" });

if (modo === "build") {
  correr([next, "build"], { NEXT_DIST_DIR: ".next-build" }).on("exit", (c) => process.exit(c ?? 1));
} else {
  await arrancar();
  console.log(`[sb-local] pronto em ${URL_LOCAL}`);
  const r = await fetch(`${URL_LOCAL}/rest/v1/mercado_config`, {
    method: "POST",
    headers: { apikey: SERVICO, authorization: `Bearer ${SERVICO}`, "content-type": "application/json" },
    body: JSON.stringify({ chave: "segredo_sha256", valor: createHash("sha256").update(SEGREDO_MERCADO).digest("hex") }),
  });
  if (!r.ok) console.error(`[sb-local] segredo do mercado: ${r.status} ${await r.text()}`);
  await new Promise((ok) => correr([tsx, "--tsconfig", "tsconfig.json", "scripts/demo.ts"]).on("exit", ok));
  console.log(`[sb-local] conta: ${EMAIL} / ${PASSWORD}`);
  const filho =
    modo === "start" ? correr([next, "start", "-p", porta], { NEXT_DIST_DIR: ".next-build" }) : correr([next, "dev", "-p", porta]);
  filho.on("exit", (c) => process.exit(c ?? 0));
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => filho.kill());
}
