// Imóveis do mercado na base de dados (migration_imoveis_mercado.sql), sem rede e sem Supabase: corre as migrações reais
// num Postgres em memória (PGlite) com os papéis do Supabase simulados. Prova que:
//   - só quem tem o segredo da recolha escreve na base partilhada (a chave pública sozinha não chega);
//   - cada imóvel novo gera sugestões para os compradores certos de TODAS as empresas, cada uma na sua empresa;
//   - as regras são as do Cockpit (zona, tipo, tipologia mínima, preço até +10%, orçamento por tipologia);
//   - descidas de preço voltam a avisar e trazem compradores novos;
//   - uma empresa não vê as sugestões da outra, e ninguém escreve na base partilhada pela app.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pasta = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORDEM = [
  "create_tables.sql", "migracao_zonas_correspondencias.sql", "migracao_escala.sql", "migracao_seguranca.sql", "migracao_notificacoes.sql",
  "migracao_apagar_conta.sql", "migracao_multiempresa.sql", "migracao_admin.sql", "migration_imoveis_mercado.sql", "migration_imoveis_mercado.sql",
  "migration_particulares.sql", "migration_particulares.sql",
];
const sql = (f) => readFileSync(path.join(pasta, f), "utf8").replace(/\r\n/g, "\n").replace(/create extension if not exists "pgcrypto";/, "");
const SEGREDO = "segredo-de-teste-com-mais-de-vinte-caracteres";

const out = [];
const ok = (nome, cond, extra = "") => out.push(`${cond ? "OK   " : "FALHA"} ${nome}${extra ? ": " + extra : ""}`);

const SHIM = `
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public, auth to anon, authenticated, service_role;
grant select on auth.users to authenticated;
grant all on auth.users to service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

const db = new PGlite();
await db.exec(SHIM);
for (const f of ORDEM) await db.exec(sql(f));
await db.exec("grant all on all tables in schema public to anon, authenticated, service_role");
ok("as migrações correm numa base nova (e a do mercado duas vezes)", true);

async function como(papel, utilizador, texto, params = []) {
  try {
    await db.exec(`set role ${papel}; select set_config('request.jwt.claim.sub', '${utilizador ?? ""}', false);`);
    const r = await db.query(texto, params);
    return { rows: r.rows, afetadas: r.affectedRows ?? r.rows.length };
  } catch (e) {
    return { erro: String(e.message || e) };
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}
const admin = (t, p) => como("service_role", null, t, p);
const id = async (t, p) => {
  const r = await admin(t, p);
  if (r.erro) throw new Error(r.erro + " :: " + t.slice(0, 80));
  return r.rows[0].id;
};

// Empresas, membros e compradores
const ea = await id("insert into empresas (codigo, nome) values ('alfa', 'Alfa') returning id");
const eb = await id("insert into empresas (codigo, nome) values ('beta', 'Beta') returning id");
const ec = await id("insert into empresas (codigo, nome, suspensa) values ('gama', 'Gama', true) returning id");
const ua = await id("insert into auth.users (email) values ('a@alfa.pt') returning id");
const ub = await id("insert into auth.users (email) values ('b@beta.pt') returning id");
const nu = await id("insert into auth.users (email) values ('fora@x.pt') returning id");
await admin("insert into membros (user_id, empresa_id) values ($1, $2), ($3, $4)", [ua, ea, ub, eb]);

async function comprador(empresa, nome, campos, zonas) {
  const c = await id("insert into contactos (nome, empresa_id) values ($1, $2) returning id", [nome, empresa]);
  const cp = await id(
    "insert into compradores (contacto_id, empresa_id, tipo_imovel, tipologia_minima, expectativa_valor, orcamentos, estado) values ($1, $2, $3, $4, $5, $6, $7) returning id",
    [c, empresa, campos.tipo ?? null, campos.tipologia ?? null, campos.valor ?? null, JSON.stringify(campos.orcamentos ?? []), campos.estado ?? "lead_qualificada"],
  );
  for (const [d, co, f] of zonas) await admin("insert into comprador_zonas (comprador_id, distrito, concelho, freguesia, empresa_id) values ($1, $2, $3, $4, $5)", [cp, d, co, f, empresa]);
  return cp;
}
const A1 = await comprador(ea, "Ana", { tipo: "Apartamento", tipologia: "T2", valor: 200000 }, [["Braga", "Guimarães", null]]);
const A2 = await comprador(ea, "Abel", { tipo: "Moradia", orcamentos: [{ tipologia: "T4", valor: 400000 }] }, [["Braga", null, null]]);
const A3 = await comprador(ea, "Alice (já comprou)", { tipo: "Apartamento", valor: 500000, estado: "negocio_concluido" }, [["Braga", null, null]]);
const B1 = await comprador(eb, "Bruno", { tipo: "Apartamento", valor: 250000 }, [["Braga", "Guimarães", "Azurém"]]);
const C1 = await comprador(ec, "Carla (empresa suspensa)", {}, [["Braga", null, null]]);

const anuncio = (n, titulo, preco, tipo, tipologia, concelho, freguesia, extra = {}) => ({
  id_portal: String(n), link: `https://www.idealista.pt/imovel/${n}/`, foto: "https://img4.idealista.pt/blur/x.jpg", titulo, resumo: "texto",
  preco: preco == null ? null : String(preco), tipo_imovel: tipo, tipologia, area_m2: "90", distrito: "Braga", concelho, freguesia, ...extra,
});
const X = anuncio(1001, "T2 em Azurém", 219000, "Apartamento", "T2", "Guimarães", "Azurém");
const Y = anuncio(1002, "Moradia T4 em Famalicão", 398000, "Moradia", "T4", "Vila Nova de Famalicão", null);
const Z = anuncio(1003, "T3 em Braga", 330000, "Apartamento", "T3", "Braga", "Braga (São Vítor)");
const V = anuncio(1004, "T2 em Creixomil", 260000, "Apartamento", "T2", "Guimarães", "Creixomil");
const MAU = anuncio(1005, "link perigoso", 100000, "Apartamento", "T2", "Guimarães", null, { link: "javascript:alert(1)" });
const T1 = anuncio(1006, "T1 em Guimarães (abaixo da tipologia mínima)", 150000, "Apartamento", "T1", "Guimarães", null);
const registar = (papel, segredo, lista, portal = "idealista") =>
  como(papel, null, "select mercado_registar($1, $2, $3::jsonb) as r", [segredo, portal, JSON.stringify(lista)]);

// 1. Segredo
let r = await registar("anon", SEGREDO, [X]);
ok("sem segredo configurado, ninguém regista", !!r.erro && /Sem acesso/.test(r.erro), r.erro);
await admin("insert into mercado_config (chave, valor) values ('segredo_sha256', encode(sha256(convert_to($1, 'UTF8')), 'hex'))", [SEGREDO]);
r = await registar("anon", "segredo-errado-mas-comprido-o-suficiente", [X]);
ok("segredo errado: recusado", !!r.erro && /Sem acesso/.test(r.erro), r.erro);
r = await registar("anon", "", [X]);
ok("segredo vazio: recusado", !!r.erro);
r = await registar("anon", SEGREDO, [X], "Portal Mau; drop");
ok("portal com caracteres estranhos: recusado", !!r.erro && /Portal/.test(r.erro), r.erro);
r = await como("anon", null, "select * from mercado_config");
ok("a chave pública não lê o segredo", !!r.erro || r.rows.length === 0, r.erro);
r = await como("authenticated", ua, "select * from mercado_config");
ok("um agente não lê o segredo", !!r.erro || r.rows.length === 0, r.erro);

// 2. Primeira recolha
r = await registar("anon", SEGREDO, [X, Y, Z, V, MAU, T1]);
const res1 = r.rows?.[0]?.r;
ok("recolha com a chave pública e o segredo", !r.erro && res1?.lidos === 5 && res1?.novos === 5, r.erro ?? JSON.stringify(res1));
ok("o link javascript: é ignorado", (await admin("select count(*)::int n from imoveis_mercado where id_portal = '1005'")).rows[0].n === 0);
const sug = async () =>
  (await admin("select s.comprador_id, i.id_portal, s.empresa_id, s.motivo, s.avisada, s.estado from sugestoes_mercado s join imoveis_mercado i on i.id = s.imovel_id order by i.id_portal")).rows;
let s = await sug();
const tem = (c, n) => s.some((x) => x.comprador_id === c && x.id_portal === String(n));
ok("X (T2 Azurém, 219 mil) serve à Ana (até 200 mil + 10%)", tem(A1, 1001));
ok("X serve ao Bruno da outra empresa (freguesia Azurém)", tem(B1, 1001));
ok("Y (moradia T4, 398 mil) serve ao Abel pelo orçamento T4 de 400 mil", tem(A2, 1002));
ok("Z (Braga) não serve à Ana (procura em Guimarães)", !tem(A1, 1003));
ok("V (260 mil) não serve à Ana (acima de 220 mil)", !tem(A1, 1004));
ok("V não serve ao Bruno (Creixomil, não Azurém)", !tem(B1, 1004));
ok("T1 não serve à Ana (tipologia mínima T2)", !tem(A1, 1006));
ok("quem já comprou não recebe sugestões", !s.some((x) => x.comprador_id === A3));
ok("empresa suspensa não recebe sugestões", !s.some((x) => x.comprador_id === C1));
ok("cada sugestão fica na empresa do comprador", s.filter((x) => x.comprador_id === B1).every((x) => x.empresa_id === eb) && s.filter((x) => x.comprador_id === A1).every((x) => x.empresa_id === ea));
ok("resultado conta as sugestões criadas", res1?.sugestoes === s.length, `${res1?.sugestoes} vs ${s.length}`);

// 3. Repetir o mesmo email não duplica nada
r = await registar("anon", SEGREDO, [X, Y, Z, V, T1]);
ok("o mesmo email outra vez: nada novo", r.rows?.[0]?.r?.novos === 0 && r.rows?.[0]?.r?.sugestoes === 0, JSON.stringify(r.rows?.[0]?.r ?? r.erro));
ok("e não duplica sugestões", (await sug()).length === s.length);

// 4. Descidas de preço
await admin("update sugestoes_mercado set avisada = true");
r = await registar("anon", SEGREDO, [{ ...X, preco: "209000" }, { ...V, preco: "210000" }]);
const res2 = r.rows?.[0]?.r;
ok("duas descidas de preço", res2?.descidas === 2, JSON.stringify(res2 ?? r.erro));
let im = (await admin("select preco, preco_anterior from imoveis_mercado where id_portal = '1001'")).rows[0];
ok("guarda o preço novo e o anterior", Number(im.preco) === 209000 && Number(im.preco_anterior) === 219000, JSON.stringify(im));
s = await sug();
ok("V baixou para 210 mil: passa a servir à Ana (motivo 'baixou')", s.some((x) => x.comprador_id === A1 && x.id_portal === "1004" && x.motivo === "baixou"));
ok("X baixou: as sugestões que já existiam voltam a avisar", s.filter((x) => x.id_portal === "1001").every((x) => x.motivo === "baixou" && !x.avisada));
ok("as outras continuam avisadas", s.filter((x) => x.id_portal === "1002").every((x) => x.avisada));
r = await registar("anon", SEGREDO, [{ ...Z, preco: "340000" }]);
ok("subir o preço não conta como descida", r.rows?.[0]?.r?.descidas === 0);

// 5. Completa dados em falta sem apagar os que havia
const semZona = anuncio(1007, "T2 sem zona", 180000, "Apartamento", "T2", null, null, { distrito: null });
await registar("anon", SEGREDO, [semZona]);
ok("anúncio sem zona não gera sugestões", !(await sug()).some((x) => x.id_portal === "1007"));
await registar("anon", SEGREDO, [{ ...semZona, distrito: "Braga", concelho: "Guimarães" }]);
im = (await admin("select distrito, concelho from imoveis_mercado where id_portal = '1007'")).rows[0];
ok("um email seguinte completa a zona", im.distrito === "Braga" && im.concelho === "Guimarães", JSON.stringify(im));
ok("e, com a zona, passa a ser sugerido (à Ana: T2 em Guimarães, 180 mil)", (await sug()).some((x) => x.comprador_id === A1 && x.id_portal === "1007"));
await registar("anon", SEGREDO, [{ ...X, concelho: "Braga", preco: "209000" }]);
im = (await admin("select concelho from imoveis_mercado where id_portal = '1001'")).rows[0];
ok("e nunca troca uma zona que já se sabia", im.concelho === "Guimarães");

// 6. Isolamento e escrita pela app
r = await como("authenticated", ua, "select s.empresa_id from sugestoes_mercado s");
ok("a empresa A só vê as suas sugestões", r.rows?.length > 0 && r.rows.every((x) => x.empresa_id === ea), r.erro);
r = await como("authenticated", ub, "select s.empresa_id from sugestoes_mercado s");
ok("a empresa B só vê as suas sugestões", r.rows?.length > 0 && r.rows.every((x) => x.empresa_id === eb), r.erro);
r = await como("authenticated", ua, "update sugestoes_mercado set estado = 'descartada' where empresa_id = $1", [eb]);
ok("A não altera sugestões de B", (r.afetadas ?? 0) === 0, r.erro);
r = await como("authenticated", ua, "select count(*)::int n from imoveis_mercado");
ok("um membro lê a base partilhada", r.rows?.[0]?.n >= 5, r.erro);
r = await como("authenticated", nu, "select count(*)::int n from imoveis_mercado");
ok("quem não é membro de nenhuma empresa não lê a base", r.rows?.[0]?.n === 0, r.erro);
r = await como("anon", null, "select count(*)::int n from imoveis_mercado");
ok("a chave pública sozinha não lê a base", !!r.erro || r.rows?.[0]?.n === 0, r.erro);
r = await como("authenticated", ua, "insert into imoveis_mercado (portal, id_portal, link) values ('x', '1', 'https://x.pt')");
ok("um agente não insere na base partilhada", !!r.erro);
r = await como("authenticated", ua, "update imoveis_mercado set preco = 1");
ok("um agente não altera a base partilhada", !!r.erro || (r.afetadas ?? 0) === 0, r.erro);
r = await como("authenticated", ua, "delete from imoveis_mercado");
ok("um agente não apaga a base partilhada", !!r.erro || (r.afetadas ?? 0) === 0, r.erro);
r = await como("authenticated", ua, "insert into sugestoes_mercado (comprador_id, imovel_id, empresa_id) select $1, id, $2 from imoveis_mercado limit 1", [A1, eb]);
ok("A não cria sugestões na empresa de B", !!r.erro);

// 7. Procura para um comprador (ficha), com a sessão do agente
const A4 = await comprador(ea, "Artur", { tipo: "Apartamento" }, [["Braga", "Guimarães", null]]);
r = await como("authenticated", ua, "select mercado_sugerir($1) as n", [A4]);
ok("procura para um comprador novo da sua empresa", r.rows?.[0]?.n >= 3, r.erro ?? String(r.rows?.[0]?.n));
r = await admin("select distinct empresa_id from sugestoes_mercado where comprador_id = $1", [A4]);
ok("as sugestões da procura ficam na empresa do agente", r.rows.length === 1 && r.rows[0].empresa_id === ea);
r = await como("authenticated", ua, "select mercado_sugerir($1) as n", [A4]);
ok("procurar outra vez não duplica", r.rows?.[0]?.n === 0, r.erro);
r = await como("authenticated", ua, "select mercado_sugerir($1) as n", [B1]);
ok("um agente não procura para compradores de outra empresa", !!r.erro || r.rows?.[0]?.n === 0, r.erro);
r = await como("anon", null, "select mercado_sugerir($1) as n", [A4]);
ok("a chave pública não chama a procura", !!r.erro);

// 8. Anúncios antigos deixam de contar
await admin("update imoveis_mercado set ultimo_visto = current_date - 200 where id_portal = '1003'");
await registar("anon", SEGREDO, [X]);
r = await admin("select ativo from imoveis_mercado where id_portal = '1003'");
ok("um anúncio que não aparece há meses fica inativo", r.rows[0].ativo === false);
const A5 = await comprador(ea, "Amélia", {}, [["Braga", "Braga", null]]);
await como("authenticated", ua, "select mercado_sugerir($1)", [A5]);
r = await admin("select count(*)::int n from sugestoes_mercado s join imoveis_mercado i on i.id = s.imovel_id where s.comprador_id = $1 and i.id_portal = '1003'", [A5]);
ok("e não é sugerido a compradores novos", r.rows[0].n === 0);

// 9. Apagar uma empresa leva as sugestões dela e deixa a base partilhada
await admin("delete from empresas where id = $1", [eb]);
r = await admin("select count(*)::int n from sugestoes_mercado where empresa_id = $1", [eb]);
ok("apagar a empresa B apaga as sugestões dela", r.rows[0].n === 0);
r = await admin("select count(*)::int n from imoveis_mercado");
ok("e a base partilhada fica", r.rows[0].n >= 6);

// 10. Zonas sem alertas (para avisar que falta guardar uma pesquisa)
const zonas = (papel, segredo) => como(papel, null, "select * from mercado_zonas_sem_alertas($1)", [segredo]);
await comprador(ea, "Alberto", { tipo: "Apartamento" }, [["Viana do Castelo", "Ponte de Lima", null]]);
await comprador(ea, "Adriana", { tipo: "Apartamento" }, [["Viana do Castelo", "Ponte de Lima", "Arcozelo"]]);
await comprador(ea, "Aurora (já comprou)", { estado: "negocio_concluido" }, [["Faro", "Lagos", null]]);
const ed = await id("insert into empresas (codigo, nome) values ('demo', 'Demonstração') returning id");
await comprador(ed, "Comprador inventado", { tipo: "Apartamento" }, [["Faro", "Tavira", null]]);
r = await zonas("anon", "segredo-errado-mas-comprido-o-suficiente");
ok("zonas sem alertas: sem o segredo, nada", !!r.erro);
r = await como("authenticated", ua, "select * from mercado_zonas_sem_alertas($1)", [SEGREDO]);
ok("zonas sem alertas: um agente não chama a função", !!r.erro);
r = await zonas("anon", SEGREDO);
const pl = r.rows?.find((z) => z.concelho === "Ponte de Lima");
ok("zonas sem alertas: Ponte de Lima, com 2 compradores", pl?.compradores === 2 && pl?.empresas === 1, JSON.stringify(r.rows ?? r.erro));
ok("zonas sem alertas: Guimarães tem anúncios recentes e não aparece", !r.rows?.some((z) => z.concelho === "Guimarães"));
ok("zonas sem alertas: a empresa de demonstração não conta", !r.rows?.some((z) => z.concelho === "Tavira"));
ok("zonas sem alertas: quem já comprou não conta", !r.rows?.some((z) => z.concelho === "Lagos"));
ok("zonas sem alertas: só zonas e contagens", r.rows?.every((z) => Object.keys(z).sort().join() === "compradores,concelho,distrito,empresas"));
await admin("update imoveis_mercado set ultimo_visto = current_date - 30, ativo = true where concelho = 'Guimarães'");
r = await zonas("anon", SEGREDO);
ok("zonas sem alertas: sem anúncios há 14 dias, Guimarães volta a aparecer", r.rows?.some((z) => z.concelho === "Guimarães"));

// Saúde da recolha (migration_particulares.sql): último anúncio por portal e portais calados.
const parados = (papel, segredo, horas = 36) => como(papel, null, "select * from mercado_portais_parados($1, $2)", [segredo, horas]);
r = await admin("select portal from mercado_portais where portal = 'idealista'");
ok("portais: a recolha regista o último anúncio do idealista", r.rows?.length === 1, r.erro);
await registar("anon", SEGREDO, [{ ...X, id_portal: "olx-1", link: "https://www.olx.pt/d/anuncio/t2-IDolx1.html" }], "olx");
r = await admin("select ultimo_em > now() - interval '1 minute' as agora from mercado_portais where portal = 'olx'");
ok("portais: um portal novo entra com a hora do anúncio", r.rows?.[0]?.agora === true, r.erro);
r = await parados("anon", "segredo-errado-mas-comprido-o-suficiente");
ok("portais parados: segredo errado recusado", !!r.erro && /Sem acesso/.test(r.erro), r.erro);
r = await como("authenticated", ua, "select * from mercado_portais_parados($1)", [SEGREDO]);
ok("portais parados: um agente não chama a função", !!r.erro);
r = await como("authenticated", ua, "select * from mercado_portais");
ok("portais: um agente não lê a tabela", !!r.erro || r.rows.length === 0);
r = await parados("anon", SEGREDO);
ok("portais parados: com alertas recentes, nenhum aparece", r.rows?.length === 0, JSON.stringify(r.rows ?? r.erro));
await admin("update mercado_portais set ultimo_em = now() - interval '2 days' where portal = 'olx'");
await admin("update mercado_portais set ultimo_em = now() - interval '20 days' where portal = 'idealista'");
r = await parados("anon", SEGREDO);
ok("portais parados: o olx calado há 2 dias aparece", r.rows?.some((p) => p.portal === "olx"), JSON.stringify(r.rows ?? r.erro));
ok("portais parados: um portal parado há mais de 14 dias já não aparece (deixou de ser usado)", !r.rows?.some((p) => p.portal === "idealista"));
await admin("update imoveis_mercado set ativo = false where portal = 'olx'");
r = await admin("select ultimo_em < now() - interval '1 day' as velho from mercado_portais where portal = 'olx'");
ok("portais: desativar anúncios antigos não conta como alerta novo", r.rows?.[0]?.velho === true, r.erro);

// Pesquisas "Particulares ...": a rota marca os anúncios desse email.
const marcar = (papel, segredo, ids, portal = "olx") => como(papel, null, "select mercado_marcar_particulares($1, $2, $3) as n", [segredo, portal, ids]);
r = await marcar("anon", "segredo-errado-mas-comprido-o-suficiente", ["olx-1"]);
ok("particulares: segredo errado recusado", !!r.erro && /Sem acesso/.test(r.erro), r.erro);
r = await como("authenticated", ua, "select mercado_marcar_particulares($1, 'olx', $2) as n", [SEGREDO, ["olx-1"]]);
ok("particulares: um agente não marca", !!r.erro);
r = await marcar("anon", SEGREDO, ["olx-1", "nao-existe"]);
ok("particulares: marca o anúncio do portal certo", r.rows?.[0]?.n === 1, JSON.stringify(r.rows ?? r.erro));
r = await marcar("anon", SEGREDO, ["olx-1"], "idealista");
ok("particulares: o mesmo id noutro portal não é tocado", r.rows?.[0]?.n === 0, JSON.stringify(r.rows ?? r.erro));
r = await admin("select anunciante from imoveis_mercado where portal = 'olx' and id_portal = 'olx-1'");
ok("particulares: fica gravado como particular", r.rows?.[0]?.anunciante === "particular", r.erro);

await db.close();
console.log(out.join("\n"));
