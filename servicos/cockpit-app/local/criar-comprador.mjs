// Cria um comprador pelo formulário (telemóvel simulado) e mede o tempo até aparecerem os imóveis do mercado.
//   node local/criar-comprador.mjs pasta-de-saida
import { chromium, devices } from "playwright";
const saida = process.argv[2] || ".";
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices["iPhone 13"], locale: "pt-PT" });
const p = await ctx.newPage();
await p.goto("http://localhost:3011/login");
await p.fill('input[type="email"]', "demo@exemplo.pt");
await p.fill('input[type="password"]', "cockpit-local-123");
await p.click('button[type="submit"]');
await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 });

await p.goto("http://localhost:3011/crm/compradores/novo");
await p.getByLabel("Nome").fill("Luís Martins");
await p.locator('label:has-text("Telemóvel") input[type="tel"]').fill("912345678");
await p.getByLabel("Tipo de negócio").selectOption("Habitação");
await p.getByLabel("Tipo de imóvel").selectOption("Apartamento");
await p.getByLabel("Tipologia mínima").selectOption("T2");
await p.getByLabel("Distrito").selectOption("Braga");
await p.getByLabel("Concelho").selectOption("Guimarães");
await p.getByRole("button", { name: "Adicionar zona" }).click();
await p.locator('label:has-text("Expectativa de valor") input').fill("230000");
await p.locator('label:has-text("Observações adicionais") textarea').fill("Casal com um bebé: quer elevador e garagem, não quer rés-do-chão.");

const t0 = Date.now();
await p.getByRole("button", { name: "Criar comprador" }).click();
await p.waitForURL(/\/crm\/compradores\/[0-9a-f-]{36}/, { timeout: 60000 });
const secao = p.locator("section", { hasText: "Imóveis do mercado" });
await secao.waitFor({ timeout: 60000 });
const tFicha = Date.now() - t0;
await secao.scrollIntoViewIfNeeded();
await p.screenshot({ path: `${saida}/novo-a-procurar.png` });
await p.waitForFunction(() => !document.body.innerText.includes("A procurar"), null, { timeout: 120000 });
const tSugestoes = Date.now() - t0;
await secao.scrollIntoViewIfNeeded();
await p.screenshot({ path: `${saida}/novo-resultado.png` });
// deslizar a fila de cartões para ver o segundo
await secao.locator("ul").evaluate((ul) => ul.scrollBy({ left: ul.clientWidth * 0.85 }));
await p.waitForTimeout(600);
await p.screenshot({ path: `${saida}/novo-segundo.png` });

const cartoes = await secao.evaluate((s) => [...s.querySelectorAll("li")].map((li) => li.innerText.split("\n").filter(Boolean).slice(0, 6).join(" | ")));
const aviso = await secao.evaluate((s) => s.querySelector(".bg-ambar-fundo.px-3")?.textContent ?? null);
console.log(JSON.stringify({ ms_ate_ficha: tFicha, ms_ate_sugestoes: tSugestoes, aviso, cartoes }, null, 1));
await b.close();
process.exit(0);
