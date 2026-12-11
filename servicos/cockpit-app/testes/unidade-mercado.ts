// Leitura dos emails de alerta dos portais (lib/mercado.ts), sem rede. Usa um email real do idealista (anonimizado, em
// testes/dados-mercado/) e casos inventados para o que esse email não tem.
import { readFileSync } from "node:fs";
import path from "node:path";
import { lerAlerta, zonaDoTexto, serveAoComprador, entidades, portalDoRemetente, dePesquisaDeParticulares, normalizarAnuncio, textoComLinks, juntarRepetidos, escolherDez, mensagemImovel, mensagemVarios, visivel } from "@/lib/mercado";
import { desvios, escolherQuase } from "@/lib/mercado-quase";
import { zonasFinais } from "@/components/crm/FormComprador";
import { zonasUnicas, naZona, escolherParticulares, nomeDoParticular, paraProprietarioDoAnuncio } from "@/lib/particulares";

const ok = (nome: string, cond: boolean, extra = "") => console.log(`${cond ? "OK   " : "FALHA"} ${nome}${extra ? ": " + extra : ""}`);

// 1. Email do idealista (estrutura de um email real; moradas, textos, ids e fotos inventados)
const real = lerAlerta(readFileSync(path.join(process.cwd(), "testes", "dados-mercado", "idealista-email-real.html"), "utf8"), "idealista");
ok("email real: os 5 anúncios", real.length === 5, String(real.length));
const r0 = real.find((x) => x.id_portal === "90000001")!;
ok("email real: link limpo", r0?.link === "https://www.idealista.pt/imovel/90000001/", r0?.link);
ok("email real: preço (e não o €/m²)", r0?.preco === 380000, String(r0?.preco));
ok("email real: 'T2 100 m²' é T2 com 100 m² (não 2100 m²)", r0?.tipologia === "T2" && r0?.area_m2 === 100, `${r0?.tipologia} ${r0?.area_m2}`);
ok("email real: tipo pelo título", real.every((x) => x.tipo_imovel === "Apartamento"));
ok(
  "email real: freguesia oficial a partir de 'São José de São Lázaro' (título cortado)",
  real.every((x) => x.concelho === "Braga" && x.distrito === "Braga" && x.freguesia === "União das freguesias de Braga (São José de São Lázaro e São João do Souto)"),
  real.map((x) => x.freguesia ?? "-").join(" / ").slice(0, 120),
);
ok("email real: foto do anúncio (não os ícones)", real.every((x) => x.foto?.startsWith("https://img4.idealista.pt/")));
ok("email real: resumo sem '€/m²' nem 'Ver N fotos'", real.every((x) => !/€\s?\/\s?m|Ver \d+ fotos/.test(x.resumo ?? "")), real[0]?.resumo?.slice(0, 80));
ok("email real: resumo com acentos certos (entidades duplas)", real.some((x) => /TERRAÇO|União/.test(x.resumo ?? "")) && real.every((x) => !/&[a-z]+;/i.test(x.resumo ?? "")));
ok("email real: os outros preços", real.map((x) => x.preco).sort().join(",") === "299900,315000,339000,360000,380000");

// 2. Casos que o email real não tem
const cartao = (href: string, titulo: string, resto: string, foto = "https://img4.idealista.pt/blur/foto.jpg") =>
  `<table><tr><td><a href="${href}"><img src="https://st3.idealista.pt/static/logo.png"><img src="${foto}"></a></td><td><a href="${href}">${titulo}</a><p>${resto}</p></td></tr></table>`;
const lidos = lerAlerta(
  cartao("https://www.idealista.pt/imovel/1234501/?xts=1", "Apartamento T2 em Azurém, Guimarães", "219.000 &euro; | T2 | 92 m&sup2; | elevador") +
    cartao("https://www.idealista.pt/imovel/1234502/", "Moradia V4 em Vila Nova de Famalicão", "398 000 € | 260 m2 | Particular") +
    cartao("https://click.idealista.pt/ls/click?u=https%3A%2F%2Fwww.idealista.pt%2Fimovel%2F1234503%2F%3Fxts%3D9", "Moradia T6 isolada", "€ 650.000 | 1.200 m² de terreno") +
    cartao("https://www.idealista.pt/imovel/1234501/", "repetido", "1 €") +
    `<a href="https://www.idealista.pt/utilizador/alertas">Gerir alertas</a>`,
  "idealista",
  "Novos anúncios: Braga",
);
ok("um anúncio por imóvel (ignora repetidos e outros links)", lidos.length === 3, String(lidos.length));
const [a, m, t] = lidos;
ok("milhares com espaço", m?.preco === 398000, String(m?.preco));
ok("preço com € antes", t?.preco === 650000, String(t?.preco));
ok("moradia 'V4' é T4", m?.tipologia === "T4" && m?.tipo_imovel === "Moradia", `${m?.tipologia} ${m?.tipo_imovel}`);
ok("T6 conta como 'T5 ou mais'", t?.tipologia === "T5 ou mais", String(t?.tipologia));
ok("área com ponto de milhares", t?.area_m2 === 1200, String(t?.area_m2));
ok("link escondido num link de seguimento", t?.id_portal === "1234503" && t?.link === "https://www.idealista.pt/imovel/1234503/", t?.link);
ok("foto: salta o logótipo", a?.foto === "https://img4.idealista.pt/blur/foto.jpg", String(a?.foto));
ok("zona com freguesia simples", a?.concelho === "Guimarães" && a?.freguesia === "Azurém", `${a?.concelho}/${a?.freguesia}`);
ok("concelho de nome comprido", m?.concelho === "Vila Nova de Famalicão", String(m?.concelho));
ok("particular reconhecido", m?.anunciante === "particular");
ok("sem zona no anúncio: usa o assunto do email", t?.concelho === "Braga" && t?.freguesia === null, `${t?.concelho}/${t?.freguesia}`);
ok("email sem anúncios", lerAlerta("<p>Olá</p>").length === 0);

// 3. Zonas
ok("texto sem zona conhecida", zonaDoTexto("Apartamento T1 com vista").concelho === null);
ok("freguesia com o concelho entre parênteses nos dados", zonaDoTexto("perto da universidade", "Apartamento T2, São Vítor, Braga").freguesia === "Braga (São Vítor)");
ok(
  "freguesia de nome único decide o concelho",
  zonaDoTexto("", "Apartamento T1 na Rua X, Gualtar").concelho === "Braga",
  JSON.stringify(zonaDoTexto("", "Apartamento T1 na Rua X, Gualtar")),
);
ok("o título manda sobre a descrição", zonaDoTexto("a 15 minutos de Braga", "Moradia T3, Amares").concelho === "Amares");
ok("nome curto de freguesia na descrição não conta", zonaDoTexto("vista para o lago", "Moradia T3, Amares").freguesia === null);

// 4. Texto
ok("entidades duplas", entidades("Uni&amp;atilde;o &amp;mdash; TERRA&Ccedil;O") === "União - TERRAÇO", entidades("Uni&amp;atilde;o &amp;mdash; TERRA&Ccedil;O"));
ok("texto para a IA mantém os links", textoComLinks('<a href="https://x.pt/a?b=1&amp;c=2">Ver</a>').includes("[link: https://x.pt/a?b=1&c=2]"));

// 5. Portais
ok("remetente do idealista", portalDoRemetente("idealista <naoresponder@idealista.pt>") === "idealista");
ok("remetente da Casafari", portalDoRemetente("CASAFARI <alerts@casafari.com>") === "casafari");
ok("remetente desconhecido", portalDoRemetente("banco@exemplo.pt") === null);
ok("pesquisa de particulares pelo assunto", dePesquisaDeParticulares("Novos anúncios para a tua pesquisa \"Particulares Braga\""));
ok("assunto normal não é de particulares", !dePesquisaDeParticulares("3 novos imóveis em Braga") && !dePesquisaDeParticulares("Apartamento particularmente bonito"));
const ia = normalizarAnuncio({ link: "https://www.casafari.com/property/987654?ref=mail", titulo: "Apartamento T3", preco: 285000, localizacao: "Azurém, Guimarães", tipologia: "T3" }, "casafari");
ok("anúncio lido pela IA: zona e tipo normalizados", ia?.concelho === "Guimarães" && ia?.freguesia === "Azurém" && ia?.tipo_imovel === "Apartamento" && ia?.tipologia === "T3", JSON.stringify(ia));
ok("anúncio lido pela IA: link sem parâmetros e id", ia?.link === "https://www.casafari.com/property/987654" && ia?.id_portal === "987654", `${ia?.link} ${ia?.id_portal}`);
ok("anúncio lido pela IA: link que não é https é recusado", normalizarAnuncio({ link: "javascript:alert(1)" }, "casafari") === null);
ok("remetentes do OLX e do CustoJusto", portalDoRemetente("OLX <noreply@olx.pt>") === "olx" && portalDoRemetente("CustoJusto <alertas@custojusto.pt>") === "custojusto");
const idDe = (link: string, portal: string) => { const x = normalizarAnuncio({ link, titulo: "Apartamento T3" }, portal); return x ? `${x.id_portal} ${x.link}` : "nada"; };
ok("OLX: id e link limpo", idDe("https://www.olx.pt/d/anuncio/t3-famalico-venda-IDJKkjQ.html?utm_source=email", "olx") === "IDJKkjQ https://www.olx.pt/d/anuncio/t3-famalico-venda-IDJKkjQ.html", idDe("https://www.olx.pt/d/anuncio/t3-famalico-venda-IDJKkjQ.html?utm_source=email", "olx"));
ok("CustoJusto: id e link limpo", idDe("https://www.custojusto.pt/braga/imobiliario/apartamentos/apartamento-t2-1-duplex-45419699?xtor=EPR", "custojusto") === "45419699 https://www.custojusto.pt/braga/imobiliario/apartamentos/apartamento-t2-1-duplex-45419699");
ok("Casa Sapo: id do anúncio", idDe("https://casa.sapo.pt/comprar-apartamento-t3-braga-maximinos-se-e-cividade-533a9c63-9bf0-11f1-9a8d-060000000057.html?utm=x", "casasapo").startsWith("533a9c63-9bf0-11f1-9a8d-060000000057 "));

const venda = (titulo: string, preco: number, tipologia = "T3") => !!normalizarAnuncio({ link: "https://www.imovirtual.com/pt/anuncio/x-ID1abc", titulo, preco, tipologia }, "imovirtual");
ok("arrendamento no título fica de fora", !venda("ARRENDA-SE c/ opção de compra, Moradia T4", 1500));
ok("casa a 1 000 € é uma renda", !venda("T1 mobilado condomínio com piscina", 1000, "T1"));
ok("renda abaixo de 1 000 € também fica de fora", !venda("Apartamento T1 no centro", 650, "T1"));
ok("vendido com inquilino é venda", venda("Apartamento T2 arrendado, ideal para investidor", 180000));
ok("ideal para arrendamento é venda", venda("Apartamento T0 ideal para arrendamento", 120000));

ok("sem preço nem tipologia fica de fora", normalizarAnuncio({ link: "https://www.imovirtual.com/pt/anuncio/x-ID1abc", titulo: "Nogueira III" }, "imovirtual") === null);
const repetido = (id: string, preco: number | null, area: number | null) => ({ id, imoveis_mercado: { preco, area_m2: area, tipologia: "T3", concelho: "Braga" } as any });
const juntos = juntarRepetidos([repetido("a", 265000, 108), repetido("b", 265000, 108.2), repetido("c", 265000, 95), repetido("d", null, 108), repetido("e", null, 108)]);
ok("o mesmo imóvel repetido fica num só cartão", juntos.map((x) => x.id).join("") === "acde" && juntos[0].repetidos.map((x) => x.id).join("") === "b", juntos.map((x) => x.id).join(""));

// Alerta imediato verdadeiro (um só anúncio): milhares de caracteres de HTML entre a foto e o preço, e a foto diz "Ver 3 fotos".
const enchimento = '<div class="mj-column-per-100" style="font-size:13px;text-align:left">'.repeat(150);
const so = lerAlerta(
  '<a href="https://www.idealista.pt/imovel/90000099/"><img src="https://img4.idealista.pt/a.jpg">Ver 3 fotos</a>' + enchimento +
    '<a href="https://www.idealista.pt/imovel/90000099/">Moradia independente em Merelim (São Pedro) e Frossos</a>' + enchimento +
    "<p>480.000 € 1.644 €/m²</p>" + enchimento + "<p>T4 292 m2</p><p>Ver todos os anúncios de Casas em Braga</p><p>T1 desde 90.000 €</p>",
  "idealista", "Casas e apartamentos em Braga",
)[0];
ok("alerta imediato: título é o do anúncio", so?.titulo === "Moradia independente em Merelim (São Pedro) e Frossos", String(so?.titulo));
ok("alerta imediato: preço, tipologia e área apesar do HTML comprido", so?.preco === 480000 && so?.tipologia === "T4" && so?.area_m2 === 292, `${so?.preco} ${so?.tipologia} ${so?.area_m2}`);
ok("alerta imediato: sem HTML nem rodapé no resumo", !/<|Ver todos/.test(so?.resumo ?? ""), String(so?.resumo).slice(0, 80));

// "Procurar imóveis": 10, a revezar entre compradores
const sug = (comprador_id: string, n: number, nota: number | null) => ({ id: comprador_id + n, comprador_id, nota, imoveis_mercado: { preco: 100000 + n, area_m2: 90, tipologia: "T2", concelho: "Braga", primeiro_visto: "2026-12-01" } as any });
const muitas = [...Array.from({ length: 20 }, (_, n) => sug("A", n, 9)), sug("B", 50, 4), sug("C", 60, null)];
const dez = escolherDez(muitas);
ok("procurar: são 10", dez.length === 10, String(dez.length));
ok("procurar: cada comprador aparece logo no início", dez.slice(0, 3).map((x) => x.comprador_id).join("") === "ABC", dez.map((x) => x.comprador_id).join(""));
ok("procurar: com menos de 10 mostra os que há", escolherDez([sug("A", 1, 5), sug("A", 2, 8)]).map((x) => x.id).join() === "A2,A1");

// Quase certos: falham uma coisa só, nunca o concelho nem o tipo
const quer = { tipo_imovel: "Moradia", tipologia_minima: "T3", expectativa_valor: 300000, orcamentos: null };
const onde = [{ distrito: "Braga", concelho: "Braga", freguesia: "Gualtar" }];
const casa = (x: object) => ({ id: "x", tipo_imovel: "Moradia", tipologia: "T3", distrito: "Braga", concelho: "Braga", freguesia: "Gualtar", preco: 300000, area_m2: 100, primeiro_visto: "2026-12-01", ...x }) as any;
ok("quase: o certo não tem falhas", desvios(quer, onde, casa({}))?.length === 0);
ok("quase: outra freguesia", desvios(quer, onde, casa({ freguesia: "Nogueira" }))?.[0] === "Noutra freguesia");
ok("quase: 15% acima", desvios(quer, onde, casa({ preco: 345000 }))?.[0] === "15% acima do orçamento");
ok("quase: um quarto a menos dentro do orçamento", desvios(quer, onde, casa({ tipologia: "T2", preco: 280000 }))?.[0] === "T2 em vez de T3");
ok("quase: duas falhas não entra", desvios(quer, onde, casa({ freguesia: "Nogueira", preco: 345000 })) === null);
ok("quase: 25% acima não entra", desvios(quer, onde, casa({ preco: 375000 })) === null);
ok("quase: o concelho nunca se alarga", desvios(quer, onde, casa({ concelho: "Barcelos", freguesia: "x" })) === null);
ok("quase: o tipo nunca se alarga", desvios(quer, onde, casa({ tipo_imovel: "Apartamento" })) === null);
const mercado = [casa({ id: "certo" }), casa({ id: "f1", freguesia: "Nogueira", preco: 290000 }), casa({ id: "f2", freguesia: "Lamas", preco: 280000 }), casa({ id: "p1", preco: 345000 }), casa({ id: "t1", tipologia: "T2", preco: 250000 })];
const quaseEscolhidos = escolherQuase(quer, onde, mercado, new Set(["f2"]), 3).map((x) => x.id).join();
ok("quase: reveza motivos, sem os certos nem os já sugeridos", quaseEscolhidos === "f1,p1,t1", quaseEscolhidos);
const zv = zonasFinais({ zonas: [{ distrito: "Braga", concelho: "Braga", freguesia: "" }], pendentes: [{ distrito: "Braga", concelho: "Barcelos", freguesia: "" }], distrito: "", concelho: "", freguesia: "" } as any);
ok("formulário: a zona por adicionar conta na mesma", zv.map((z) => z.concelho).join() === "Braga,Barcelos", zv.map((z) => z.concelho).join());

// Mensagens e notas baixas
const um = mensagemImovel("Ana Silva", { titulo: "Moradia T4 em Merelim", link: "https://x/1", preco: 480000 });
ok("mensagem: primeiro nome, preço e link", um.startsWith("Olá Ana,") && um.includes("Moradia T4 em Merelim, 480") && um.includes("https://x/1"), um.split("\n")[1]);
const tres = mensagemVarios("Ana Silva", [1, 2, 3].map((n) => ({ titulo: "Casa " + n, link: "https://x/" + n, preco: null })));
ok("vários: numerados numa só mensagem", tres.includes("separei 3 imóveis") && tres.includes("3. Casa 3\nhttps://x/3"));
ok("vários: com um só é a mensagem normal", mensagemVarios("Ana", [{ titulo: "Casa", link: "l", preco: null }]) === mensagemImovel("Ana", { titulo: "Casa", link: "l", preco: null }));
ok("nota baixa escondida, sem nota e enviados à vista", !visivel({ nota: 4, estado: "nova" }) && visivel({ nota: null, estado: "nova" }) && visivel({ nota: 2, estado: "enviada" }) && visivel({ nota: 5, estado: "nova" }));

// 6. Regras (iguais às do SQL)
const zonas = [{ distrito: "Braga", concelho: "Guimarães", freguesia: null }];
const perfil = { tipo_imovel: "Apartamento", tipologia_minima: "T2", expectativa_valor: 200000, orcamentos: null };
ok("regras: serve dentro dos 10%", serveAoComprador(perfil, zonas, a));
ok("regras: fora da zona não serve", !serveAoComprador(perfil, zonas, real[0]));
ok("regras: acima de 10% não serve", !serveAoComprador({ ...perfil, expectativa_valor: 190000 }, zonas, a));
ok("regras: tipo diferente não serve", !serveAoComprador(perfil, [{ distrito: "Braga", concelho: "Vila Nova de Famalicão", freguesia: null }], m));

// Vendas particulares (lib/particulares.ts)
{

  const z = zonasUnicas([
    { distrito: "Braga", concelho: "Braga" }, { distrito: "Braga", concelho: "Braga" }, { distrito: "Porto", concelho: null },
    { distrito: "Porto", concelho: "Maia" }, { distrito: null, concelho: null },
  ]);
  ok("particulares: zonas sem repetidos, distrito inteiro engole os concelhos", z.length === 2 && z.some((x) => x.distrito === "Porto" && x.concelho === null), JSON.stringify(z));
  ok("particulares: na zona pelo concelho", naZona({ distrito: "Braga", concelho: "Braga" }, z) && !naZona({ distrito: "Braga", concelho: "Guimarães" }, z));
  ok("particulares: distrito inteiro aceita qualquer concelho", naZona({ distrito: "Porto", concelho: "Gaia" }, z));
  const base = { portal: "olx", id_portal: "1", foto: null, titulo: "T2 no centro", resumo: null, tipo_imovel: "Apartamento", tipologia: "T2", area_m2: null, distrito: "Braga", concelho: "Braga", freguesia: null, preco_anterior: null, anunciante: "particular" };
  const lista = [
    { ...base, id: "a", link: "https://www.olx.pt/d/anuncio/a-IDa.html", preco: 200000, primeiro_visto: "2026-12-01" },
    { ...base, id: "b", link: "https://www.olx.pt/d/anuncio/b-IDb.html", preco: 180000, preco_anterior: 190000, primeiro_visto: "2026-11-01" },
    { ...base, id: "c", link: "https://www.olx.pt/d/anuncio/c-IDc.html", preco: 150000, primeiro_visto: "2026-12-05" },
    { ...base, id: "d", link: "https://x.pt/d", preco: 1, primeiro_visto: "2026-12-09", anunciante: null },
    { ...base, id: "e", link: "https://x.pt/e", preco: 1, primeiro_visto: "2026-12-09", concelho: "Guimarães" },
    { ...base, id: "f", link: "https://x.pt/f", preco: 1, primeiro_visto: "2026-12-09" },
  ];
  const r = escolherParticulares(lista, z, new Set(["f"]), ["https://www.olx.pt/d/anuncio/c-IDc.html/?utm=x"]);
  ok("particulares: tira profissionais, fora de zona, já decididos e já no CRM", r.map((x) => x.id).join() === "b,a", r.map((x) => x.id).join());
  ok("particulares: os que baixaram vêm primeiro", r[0].id === "b");
  ok("particulares: nome provisório", nomeDoParticular(base) === "Particular - T2 Braga" && nomeDoParticular({ tipologia: null, tipo_imovel: null, concelho: null, distrito: null }) === "Particular - Imóvel");
  const pp = paraProprietarioDoAnuncio(lista[0]);
  ok("particulares: proprietário já preenchido", pp.proprietario.valor === 200000 && pp.proprietario.link_imovel === lista[0].link && pp.contacto.canal_origem === "OLX" && pp.contacto.telemovel === null);
}
