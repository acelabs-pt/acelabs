import { readFile } from "node:fs/promises";
import path from "node:path";
import { exigirSocio } from "@/lib/sessao";

export const dynamic = "force-dynamic";

// A apresentação comercial do Cockpit (HTML de ecrã inteiro). Só se serve a sócios com sessão iniciada.
export async function GET() {
  await exigirSocio();
  const html = await readFile(path.join(process.cwd(), "content", "proposta-comercial.html"), "utf8");
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
