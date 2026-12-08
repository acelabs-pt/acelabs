// Supabase FALSO para correr o Cockpit totalmente no computador, sem tocar em nenhum projeto real.
// Postgres em memória (PGlite) com o SQL verdadeiro da app (tabelas, RLS, funções) e uma imitação do que a app usa
// do PostgREST e da autenticação. Só para desenvolvimento: não é seguro nem completo. Os dados perdem-se ao parar.
import { PGlite } from "@electric-sql/pglite";
import { createServer } from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORTA = Number(process.env.SB_LOCAL_PORTA || 54321);
const SEGREDO = "segredo-local-sem-valor";

const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
export function jwt(claims) {
  const base = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}`;
  return `${base}.${createHmac("sha256", SEGREDO).update(base).digest("base64url")}`;
}
const LONGE = 2000000000;
export const ANON = jwt({ role: "anon", exp: LONGE });
export const SERVICO = jwt({ role: "service_role", exp: LONGE });
export const URL_LOCAL = `http://127.0.0.1:${PORTA}`;
export const EMAIL = "demo@exemplo.pt";
export const PASSWORD = "cockpit-local-123";

const SHIM = `
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text,
  user_metadata jsonb default '{}'::jsonb, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_user::text $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant select on auth.users to authenticated;
grant all on auth.users to service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

const ORDEM = [
  "create_tables.sql", "migracao_zonas_correspondencias.sql", "migracao_escala.sql", "migracao_seguranca.sql",
  "migracao_notificacoes.sql", "migracao_apagar_conta.sql", "migracao_multiempresa.sql", "migracao_admin.sql",
  "migration_feedback.sql", "migracao_funil_proprietarios.sql",
];

const db = new PGlite();
let FKS = [];
let PKS = {};
let COLUNAS = {};

async function preparar() {
  await db.exec(SHIM);
  const extra = existsSync(path.join(raiz, "local", "migracoes.txt"))
    ? readFileSync(path.join(raiz, "local", "migracoes.txt"), "utf8").split(/\r?\n/).filter(Boolean)
    : [];
  for (const f of [...ORDEM, ...extra]) {
    const sql = readFileSync(path.join(raiz, f), "utf8").replace(/\r\n/g, "\n").replace(/create extension if not exists "?pgcrypto"?;/g, "");
    try {
      await db.exec(sql);
    } catch (e) {
      console.error(`[sb-local] ${f}: ${e.message}`);
    }
  }
  await db.exec("grant all on all tables in schema public to anon, authenticated, service_role");
  FKS = (
    await db.query(`
      select c.conrelid::regclass::text as de, c.confrelid::regclass::text as para,
        (select a.attname from pg_attribute a where a.attrelid = c.conrelid and a.attnum = c.conkey[array_length(c.conkey,1)]) as col,
        (select a.attname from pg_attribute a where a.attrelid = c.confrelid and a.attnum = c.confkey[array_length(c.confkey,1)]) as alvo
      from pg_constraint c join pg_namespace n on n.oid = c.connamespace
      where c.contype = 'f' and n.nspname = 'public'`)
  ).rows;
  for (const r of (
    await db.query(`select c.conrelid::regclass::text as t, (select string_agg(a.attname, ',') from pg_attribute a where a.attrelid = c.conrelid and a.attnum = any(c.conkey)) as cols
      from pg_constraint c join pg_namespace n on n.oid = c.connamespace where c.contype = 'p' and n.nspname = 'public'`)
  ).rows)
    PKS[r.t] = r.cols.split(",");
  for (const r of (await db.query("select table_name, column_name from information_schema.columns where table_schema = 'public'")).rows)
    (COLUNAS[r.table_name] ??= new Set()).add(r.column_name);

  // Uma empresa de demonstração e uma conta para entrar.
  const emp = (await db.query("insert into empresas (codigo, nome) values ('demo', 'Demonstração') returning id")).rows[0].id;
  const u = (await db.query("insert into auth.users (email, password, user_metadata) values ($1, $2, $3) returning id", [EMAIL, PASSWORD, { nome: "Alex Silva" }])).rows[0].id;
  await db.query("insert into membros (user_id, empresa_id) values ($1, $2)", [u, emp]);
}

// ---------------------------------------------------------------------------
// Tradução do PostgREST
// ---------------------------------------------------------------------------
const ident = (s) => {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s)) throw new Error(`identificador inválido: ${s}`);
  return `"${s}"`;
};

/** Separa por vírgulas de topo (fora de parênteses). */
function partir(s) {
  const out = [];
  let n = 0;
  let atual = "";
  for (const ch of s) {
    if (ch === "(") n++;
    if (ch === ")") n--;
    if (ch === "," && n === 0) {
      out.push(atual);
      atual = "";
    } else atual += ch;
  }
  if (atual) out.push(atual);
  return out.map((x) => x.trim()).filter(Boolean);
}

let alias = 0;
function colunasSelect(tabela, aliasT, select) {
  const partes = partir(select || "*");
  return partes
    .map((p) => {
      const m = p.match(/^(?:([a-z_]+):)?([a-z_]+)(!inner)?\((.*)\)$/s);
      if (!m) {
        if (p === "*") return `${aliasT}.*`;
        return `${aliasT}.${ident(p.split("::")[0])}`;
      }
      const [, nome, rel, , dentro] = m;
      const a = `e${++alias}`;
      const sub = colunasSelect(rel, a, dentro);
      const paraUm = FKS.find((f) => f.de === tabela && f.para === rel);
      if (paraUm)
        return `(select row_to_json(x) from (select ${sub} from ${ident(rel)} ${a} where ${a}.${ident(paraUm.alvo)} = ${aliasT}.${ident(paraUm.col)}) x) as ${ident(nome || rel)}`;
      const paraMuitos = FKS.find((f) => f.de === rel && f.para === tabela);
      if (paraMuitos)
        return `(select coalesce(json_agg(x), '[]'::json) from (select ${sub} from ${ident(rel)} ${a} where ${a}.${ident(paraMuitos.col)} = ${aliasT}.${ident(paraMuitos.alvo)}) x) as ${ident(nome || rel)}`;
      throw new Error(`sem relação entre ${tabela} e ${rel}`);
    })
    .join(", ");
}

const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };
function condicao(col, expr, params, a) {
  let negar = false;
  if (expr.startsWith("not.")) {
    negar = true;
    expr = expr.slice(4);
  }
  const i = expr.indexOf(".");
  const op = expr.slice(0, i);
  let v = expr.slice(i + 1);
  const c = `${a}.${ident(col)}`;
  let sql;
  if (op === "is") sql = `${c} is ${["null", "true", "false"].includes(v) ? v : "null"}`;
  else if (op === "in") {
    const vals = partir(v.slice(1, -1)).map((x) => x.replace(/^"(.*)"$/, "$1"));
    sql = vals.length ? `${c} in (${vals.map((x) => `$${params.push(x)}`).join(",")})` : "false";
  } else if (OPS[op]) {
    if (op === "like" || op === "ilike") v = v.replace(/\*/g, "%");
    sql = `${c}${op === "like" || op === "ilike" ? "::text" : ""} ${OPS[op]} $${params.push(v)}`;
  } else throw new Error(`operador não suportado: ${op}`);
  return negar ? `not (${sql})` : sql;
}

function logica(tipo, texto, params, a) {
  const partes = partir(texto.slice(1, -1)).map((p) => {
    const m = p.match(/^(and|or)(\(.*\))$/s);
    if (m) return logica(m[1], m[2], params, a);
    const i = p.indexOf(".");
    return condicao(p.slice(0, i), p.slice(i + 1), params, a);
  });
  return `(${partes.join(` ${tipo} `)})`;
}

const RESERVADOS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function onde(q, params, a) {
  const conds = [];
  for (const [k, v] of q) {
    if (RESERVADOS.has(k) || k.includes(".")) continue;
    if (k === "or" || k === "and") conds.push(logica(k, v, params, a));
    else conds.push(condicao(k, v, params, a));
  }
  return conds.length ? ` where ${conds.join(" and ")}` : "";
}
function ordem(q, a) {
  const o = q.get("order");
  if (!o) return "";
  return ` order by ${o
    .split(",")
    .map((p) => {
      const [col, dir, nulls] = p.split(".");
      return `${a}.${ident(col)}${dir === "desc" ? " desc" : " asc"}${nulls === "nullsfirst" || dir === "nullsfirst" ? " nulls first" : nulls === "nullslast" || dir === "nullslast" ? " nulls last" : ""}`;
    })
    .join(", ")}`;
}
function janela(q) {
  let s = "";
  const l = q.get("limit");
  const o = q.get("offset");
  if (l) s += ` limit ${Number(l)}`;
  else s += " limit 1000";
  if (o) s += ` offset ${Number(o)}`;
  return s;
}

// ---------------------------------------------------------------------------
// Execução com o papel de quem pede (RLS a sério)
// ---------------------------------------------------------------------------
let fila = Promise.resolve();
function emSerie(fn) {
  const p = fila.then(fn, fn);
  fila = p.catch(() => {});
  return p;
}
function comoQuem(claims, fn) {
  return emSerie(async () => {
    const papel = ["anon", "authenticated", "service_role"].includes(claims?.role) ? claims.role : "anon";
    return db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [claims?.sub ?? ""]);
      await tx.exec(`set local role ${papel}`);
      return fn(tx);
    });
  });
}

async function rest(metodo, tabela, q, corpo, cab, claims) {
  const prefer = String(cab.prefer || "");
  const querUm = String(cab.accept || "").includes("vnd.pgrst.object");
  const select = q.get("select") || "*";
  const params = [];
  const devolve = prefer.includes("return=representation");

  const saida = (linhas, total, status = 200) => {
    const headers = {};
    if (total != null) headers["content-range"] = `${linhas.length ? `0-${linhas.length - 1}` : "*"}/${total}`;
    if (querUm) {
      if (linhas.length !== 1)
        return { status: 406, body: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `Results contain ${linhas.length} rows` }, headers };
      return { status, body: linhas[0], headers };
    }
    return { status, body: linhas, headers };
  };

  return comoQuem(claims, async (tx) => {
    if (metodo === "GET" || metodo === "HEAD") {
      const w = onde(q, params, "t");
      const cols = colunasSelect(tabela, "t", select);
      let total = null;
      if (prefer.includes("count=")) total = (await tx.query(`select count(*)::int as n from ${ident(tabela)} t${w}`, params)).rows[0].n;
      if (metodo === "HEAD") return { status: 200, body: null, headers: total != null ? { "content-range": `*/${total}` } : {} };
      const r = await tx.query(`select coalesce(json_agg(x), '[]'::json) as j from (select ${cols} from ${ident(tabela)} t${w}${ordem(q, "t")}${janela(q)}) x`, params);
      return saida(r.rows[0].j, total);
    }

    let sql;
    if (metodo === "POST") {
      const linhas = Array.isArray(corpo) ? corpo : [corpo];
      if (!linhas.length) return saida([], null, 201);
      const chaves = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
      params.push(JSON.stringify(linhas));
      let conflito = "";
      if (prefer.includes("resolution=")) {
        const alvo = (q.get("on_conflict") || (PKS[tabela] || []).join(",")).split(",").map((s) => s.trim());
        const resto = chaves.filter((c) => !alvo.includes(c));
        conflito =
          prefer.includes("ignore-duplicates") || !resto.length
            ? ` on conflict (${alvo.map(ident)}) do nothing`
            : ` on conflict (${alvo.map(ident)}) do update set ${resto.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}`;
      }
      sql = chaves.length
        ? `insert into ${ident(tabela)} (${chaves.map(ident)}) select ${chaves.map(ident)} from json_populate_recordset(null::${ident(tabela)}, $1::json)${conflito} returning *`
        : `insert into ${ident(tabela)} default values returning *`;
      if (!chaves.length) params.length = 0;
    } else if (metodo === "PATCH") {
      const chaves = Object.keys(corpo || {});
      if (!chaves.length) return saida([], null);
      params.push(JSON.stringify(corpo));
      const set = chaves.map((c) => `${ident(c)} = (json_populate_record(null::${ident(tabela)}, $1::json)).${ident(c)}`).join(", ");
      sql = `update ${ident(tabela)} as t set ${set}${onde(q, params, "t")} returning t.*`;
    } else if (metodo === "DELETE") {
      sql = `delete from ${ident(tabela)} as t${onde(q, params, "t")} returning t.*`;
    } else return { status: 405, body: { message: "método" } };

    if (!devolve) {
      await tx.query(sql, params);
      return { status: metodo === "POST" ? 201 : 204, body: null };
    }
    // Embeds sobre o que foi escrito: junta-se à tabela por chave depois da escrita.
    const r = await tx.query(sql, params);
    let linhas = r.rows;
    if (select !== "*" || metodo !== "DELETE") {
      const pk = (PKS[tabela] || ["id"]).filter((c) => c !== "empresa_id");
      if (metodo !== "DELETE" && linhas.length && pk.length === 1 && COLUNAS[tabela]?.has(pk[0])) {
        const ids = linhas.map((l) => l[pk[0]]);
        const r2 = await tx.query(
          `select coalesce(json_agg(x), '[]'::json) as j from (select ${colunasSelect(tabela, "t", select)} from ${ident(tabela)} t where t.${ident(pk[0])} in (${ids.map((_, i) => `$${i + 1}`)})) x`,
          ids,
        );
        linhas = r2.rows[0].j;
      } else if (linhas.length) {
        const j = await tx.query("select 1");
        void j;
        linhas = JSON.parse(JSON.stringify(linhas));
      }
    }
    return saida(linhas, null, metodo === "POST" ? 201 : 200);
  });
}

async function rpc(nome, args, q, cab, claims) {
  const info = await emSerie(() =>
    db.query("select proretset, prorettype::regtype::text as tipo from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace limit 1", [nome]),
  );
  if (!info.rows.length) return { status: 404, body: { code: "PGRST202", message: `função ${nome} não existe` } };
  const { proretset, tipo } = info.rows[0];
  const params = [];
  const lista = Object.entries(args || {}).map(([k, v]) => `${ident(k)} => $${params.push(v)}`).join(", ");
  return comoQuem(claims, async (tx) => {
    if (proretset) {
      const extra = new URLSearchParams([...q].filter(([k]) => k !== "select"));
      const filtros = new URLSearchParams([...extra].filter(([k]) => RESERVADOS.has(k)));
      const r = await tx.query(`select coalesce(json_agg(x), '[]'::json) as j from (select * from ${ident(nome)}(${lista}) t${ordem(filtros, "t")}${janela(filtros)}) x`, params);
      return { status: 200, body: r.rows[0].j };
    }
    const r = await tx.query(`select to_json(${ident(nome)}(${lista})) as j`, params);
    return { status: tipo === "void" ? 204 : 200, body: tipo === "void" ? null : r.rows[0].j };
  });
}

// ---------------------------------------------------------------------------
// Autenticação
// ---------------------------------------------------------------------------
const refrescos = new Map();
const utilizador = (u) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  email: u.email,
  user_metadata: u.user_metadata || {},
  app_metadata: { provider: "email" },
  created_at: u.created_at,
  last_sign_in_at: u.last_sign_in_at,
});
function sessao(u) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
  const refresh = randomUUID();
  refrescos.set(refresh, u.id);
  return {
    access_token: jwt({ sub: u.id, role: "authenticated", aud: "authenticated", email: u.email, user_metadata: u.user_metadata, session_id: randomUUID(), exp }),
    token_type: "bearer",
    expires_in: 7 * 24 * 3600,
    expires_at: exp,
    refresh_token: refresh,
    user: utilizador(u),
  };
}
const um = async (sql, p) => (await emSerie(() => db.query(sql, p))).rows[0];

async function auth(metodo, rota, q, corpo, claims) {
  const mau = (msg, status = 400) => ({ status, body: { error: "invalid_grant", error_description: msg, msg } });
  if (rota === "token") {
    let u;
    if (q.get("grant_type") === "password") u = await um("select * from auth.users where email = $1 and password = $2", [String(corpo.email).toLowerCase(), corpo.password]);
    else u = await um("select * from auth.users where id = $1", [refrescos.get(corpo.refresh_token) ?? "00000000-0000-0000-0000-000000000000"]);
    return u ? { status: 200, body: sessao(u) } : mau("Invalid login credentials");
  }
  if (rota === "user") {
    const u = claims?.sub && (await um("select * from auth.users where id = $1", [claims.sub]));
    if (!u) return mau("sem sessão", 401);
    if (metodo === "PUT") {
      if (corpo.password) await um("update auth.users set password = $1 where id = $2", [corpo.password, u.id]);
      if (corpo.data) u.user_metadata = { ...(u.user_metadata || {}), ...corpo.data };
      await um("update auth.users set user_metadata = $1 where id = $2", [u.user_metadata, u.id]);
    }
    return { status: 200, body: utilizador(u) };
  }
  if (rota === "logout") return { status: 204, body: null };
  if (rota === "recover") return { status: 200, body: {} };
  if (rota === "settings") return { status: 200, body: { disable_signup: true } };
  if (rota.startsWith("admin/users")) {
    if (claims?.role !== "service_role") return mau("sem permissão", 403);
    const id = rota.split("/")[2];
    if (metodo === "POST") {
      const u = await um("insert into auth.users (email, password, user_metadata) values ($1, $2, $3) returning *", [
        String(corpo.email).toLowerCase(), corpo.password ?? randomUUID(), corpo.user_metadata ?? {},
      ]);
      return { status: 200, body: utilizador(u) };
    }
    if (metodo === "DELETE") {
      await um("delete from auth.users where id = $1", [id]);
      return { status: 200, body: {} };
    }
    const r = await emSerie(() => db.query("select * from auth.users"));
    return { status: 200, body: { users: r.rows.map(utilizador), aud: "authenticated" } };
  }
  return mau("rota de autenticação não imitada: " + rota, 404);
}

// ---------------------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------------------
function lerClaims(cab) {
  const token = String(cab.authorization || "").replace(/^Bearer /i, "") || String(cab.apikey || "");
  try {
    const [h, p, s] = token.split(".");
    if (createHmac("sha256", SEGREDO).update(`${h}.${p}`).digest("base64url") !== s) return null;
    const c = JSON.parse(Buffer.from(p, "base64url"));
    return c.exp * 1000 > Date.now() ? c : null;
  } catch {
    return null;
  }
}

export async function arrancar() {
  await preparar();
  const servidor = createServer((req, res) => {
    const partes = [];
    req.on("data", (d) => partes.push(d));
    req.on("end", async () => {
      res.setHeader("access-control-allow-origin", req.headers.origin || "*");
      res.setHeader("access-control-allow-credentials", "true");
      res.setHeader("access-control-allow-headers", req.headers["access-control-request-headers"] || "*");
      res.setHeader("access-control-allow-methods", "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS");
      res.setHeader("access-control-expose-headers", "content-range");
      if (req.method === "OPTIONS") return res.writeHead(204).end();
      const url = new URL(req.url, URL_LOCAL);
      let r;
      try {
        const bruto = Buffer.concat(partes).toString();
        const corpo = bruto && String(req.headers["content-type"] || "").includes("json") ? JSON.parse(bruto) : {};
        const claims = lerClaims(req.headers);
        const p = url.pathname.split("/").filter(Boolean);
        if (p[0] === "auth") r = await auth(req.method, p.slice(2).join("/"), url.searchParams, corpo, claims);
        else if (p[0] === "rest" && p[2] === "rpc") r = await rpc(p[3], req.method === "GET" ? {} : corpo, url.searchParams, req.headers, claims);
        else if (p[0] === "rest") r = await rest(req.method, p[2], url.searchParams, corpo, req.headers, claims);
        else r = { status: 200, body: {} }; // functions e storage: faz de conta
      } catch (e) {
        r = { status: 400, body: { code: e.code || "LOCAL", message: e.message } };
        console.error(`[sb-local] ${req.method} ${url.pathname}${url.search.slice(0, 120)}: ${e.message}`);
      }
      res.writeHead(r.status, { "content-type": "application/json", ...(r.headers || {}) });
      res.end(r.body === null || r.status === 204 ? undefined : JSON.stringify(r.body));
    });
  });
  await new Promise((ok) => servidor.listen(PORTA, "127.0.0.1", ok));
  return servidor;
}
