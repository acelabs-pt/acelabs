// Entra na app local num telemóvel simulado, abre a ficha de um comprador e tira screenshots da secção do mercado.
//   node local/ver-ficha.mjs "Nome do comprador" pasta-de-saida
import { chromium, devices } from "playwright";
const [nome = "Ana Rita Fernandes", saida = "."] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices["iPhone 13"], locale: "pt-PT" });
const p = await ctx.newPage();
await p.goto("http://localhost:3011/login");
await p.fill('input[type="email"]', "demo@exemplo.pt");
await p.fill('input[type="password"]', "cockpit-local-123");
await p.click('button[type="submit"]');
await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 });
await p.goto("http://localhost:3011/crm/compradores");
await p.getByText(nome, { exact: true }).first().click();
await p.waitForURL(/\/crm\/compradores\/[0-9a-f-]{36}/, { timeout: 60000 });
const secao = p.locator("section", { hasText: "Imóveis do mercado" });
await secao.waitFor({ timeout: 60000 });
await p.waitForFunction(() => !document.body.innerText.includes("A procurar"), null, { timeout: 120000 });
// a secção encostada ao topo (por baixo do cabeçalho fixo do CRM), para o cartão inteiro caber no ecrã
await secao.evaluate((s) => { s.scrollIntoView({ block: "start" }); window.scrollBy(0, -130); });
await p.waitForTimeout(400);
await p.screenshot({ path: `${saida}/ficha.png` });
await secao.screenshot({ path: `${saida}/secao.png` });
await secao.locator("li").first().screenshot({ path: `${saida}/cartao.png` });
const resumo = await secao.evaluate((s) => ({
  cabecalho: s.querySelector("p")?.textContent,
  cartoes: [...s.querySelectorAll("li")].map((li) => li.innerText.split("\n").filter(Boolean).slice(0, 4).join(" | ")),
  links: [...s.querySelectorAll("li a")].filter((a) => a.textContent === "Ver anúncio").map((a) => a.href),
}));
console.log(JSON.stringify(resumo, null, 1));
await b.close();
process.exit(0);
