// Corre a leitura dos alertas (lib/mercado.ts) sobre um HTML de email real: npx tsx local/ler-eml.ts <ficheiro.html> [portal]
import { readFileSync } from "node:fs";
import { lerAlerta } from "@/lib/mercado";
const lidos = lerAlerta(readFileSync(process.argv[2], "utf8"), process.argv[3] || "idealista");
console.log(lidos.length, "anúncios");
for (const l of lidos) console.log(JSON.stringify({ ...l, resumo: l.resumo?.slice(0, 160), foto: l.foto?.slice(0, 50) }));
