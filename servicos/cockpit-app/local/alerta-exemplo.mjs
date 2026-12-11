// Simula a rotina do Gmail (integracoes/alertas-gmail.gs) contra a app local: envia emails de alerta para
// /api/mercado/recolher. Uso, com a app local a correr (node local/arrancar.mjs):
//   node local/alerta-exemplo.mjs real      email real do idealista (anonimizado, Braga centro)
//   node local/alerta-exemplo.mjs manha     alerta inventado de Guimarães, no mesmo formato de cartões
//   node local/alerta-exemplo.mjs tarde     o mesmo alerta mais tarde: uma descida de preço e um anúncio novo
//   node local/alerta-exemplo.mjs particulares  o alerta da manhã vindo de uma pesquisa "Particulares" (todos ficam particulares)
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORTA = process.env.PORTA || "3011";
const SEGREDO = process.env.MERCADO_SEGREDO || "segredo-local-do-mercado-sem-valor-123";
const qual = process.argv[2] || "real";

const A = (id, titulo, preco, t, area, desc) => ({ id, titulo, preco, t, area, desc });
const MANHA = [
  A(34100101, "Apartamento T2 na Rua de Azurém, Azurém, Guimarães", "219.000", "T2", 92, "2º andar com elevador, a 400 m do campus de Azurém da Universidade do Minho, varanda, lugar de garagem."),
  A(34100102, "Apartamento T2 na Rua D. João I, Creixomil, Guimarães", "198.000", "T2", 85, "Rés-do-chão com logradouro, cozinha remodelada, perto da escola secundária. Sem garagem."),
  A(34100103, "Apartamento T3 na Avenida de Londres, Azurém, Guimarães", "245.000", "T3", 128, "3º andar, elevador, dois lugares de garagem, a 10 minutos a pé da universidade, bom estado."),
  A(34100104, "Moradia T3 em Esporões, Braga", "349.000", "T3", 190, "Moradia em banda com jardim e garagem para dois carros, zona sossegada, precisa de pintura."),
  A(34100105, "Apartamento T2 na Rua de Urgezes, Urgezes, Guimarães", "205.000", "T2", 88, "1º andar sem elevador, lugar de garagem, exposição nascente/poente, perto de escolas e comércio."),
  A(34100106, "Apartamento T3 em Matosinhos", "289.000", "T3", 118, "A 300 m da praia, 2º andar com elevador, garagem, condomínio fechado."),
];
const TARDE = [
  A(34100101, "Apartamento T2 na Rua de Azurém, Azurém, Guimarães", "209.000", "T2", 92, "2º andar com elevador, a 400 m do campus de Azurém da Universidade do Minho, varanda, lugar de garagem."),
  A(34100107, "Apartamento T2 na Rua da Universidade, Azurém, Guimarães", "226.000", "T2", 98, "Particular. 4º andar com elevador, ao lado do campus da Universidade do Minho, totalmente remodelado, box para 2 carros."),
];
const cartao = (x) => `
<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px"><tr>
  <td style="padding-left:12px">
    <a href="https://www.idealista.pt/imovel/${x.id}/?xts=582&amp;utm_source=alert" style="font-weight:bold">${x.titulo}</a>
    <p style="font-size:18px">${x.preco} &euro;</p>
    <p>${x.t} | ${x.area} m&sup2;</p>
    <p>${x.desc}</p>
  </td></tr></table>`;

let html, assunto;
if (qual === "real") {
  html = readFileSync(path.join(raiz, "testes", "dados-mercado", "idealista-email-real.html"), "utf8");
  assunto = "5 anúncios recomendados para ti";
} else {
  html = `<html><body><h1>Novos anúncios que correspondem à tua pesquisa</h1>${(qual === "tarde" ? TARDE : MANHA).map(cartao).join("")}
<p>Recebes este email porque guardaste uma pesquisa. <a href="https://www.idealista.pt/utilizador/alertas">Gerir alertas</a></p></body></html>`;
  assunto = qual === "tarde" ? "Guimarães: 1 anúncio novo e 1 baixou de preço" : qual === "particulares" ? "Particulares Guimarães: 6 anúncios novos" : "Guimarães: 6 anúncios novos";
}

const r = await fetch(`http://localhost:${PORTA}/api/mercado/recolher`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${SEGREDO}` },
  body: JSON.stringify({ html, de: "idealista <naoresponder@idealista.pt>", assunto }),
});
console.log(r.status, await r.text());
