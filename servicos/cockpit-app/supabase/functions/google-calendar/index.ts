// Ligação do Cockpit ao Google Calendar (só Cockpit -> Google, só visitas). Faz três coisas:
//   1. { acao: "ligar" | "desligar" } pedido pela app, com a sessão do consultor.
//   2. GET ?code&state: regresso do Google (chega por cockpit.acelabs.pt/api/google/callback).
//   3. Com o cabeçalho x-cron-secret: acerta o Google de todas as ligações (de minuto a minuto).
// As chaves do Google ficam em google_ligacoes, que só a service role lê.
//
// Publicar: supabase functions deploy google-calendar --no-verify-jwt   (a sessão é verificada aqui dentro)
// Segredos: supabase secrets set GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=...   (CRON_SECRET já existe)

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { assinatura, corpoEvento, eDoConsultor, idEvento, lerOpcoes, planear, type TarefaVisita } from "../_shared/visitas.ts";

const APP = "https://cockpit.acelabs.pt";
const REGRESSO = `${APP}/api/google/callback`;
// A permissão mais pequena que serve: o Cockpit só mexe nos calendários que ele próprio cria.
const PERMISSAO = "https://www.googleapis.com/auth/calendar.app.created";
const API = "https://www.googleapis.com/calendar/v3";
const COLUNAS = "id, titulo, tipo, inicio, fim, nao_feita_em, criado_por, google_incluir, contacto_id";
const CORS = {
  "Access-Control-Allow-Origin": APP,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Ligacao = { user_id: string; refresh_token: string; calendario_id: string; opcoes?: unknown };
type Tarefa = TarefaVisita & { contacto_id: string | null };

const env = (n: string) => Deno.env.get(n) ?? "";
const responder = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: CORS });
const voltar = (resultado: string) => Response.redirect(`${APP}/google-ligado?r=${resultado}`, 302);

// O "state" leva quem pediu a ligação, assinado e com prazo de 10 minutos.
async function selo(texto: string): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("GOOGLE_CLIENT_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function lerState(state: string): Promise<string | null> {
  const [userId, prazo, dado] = state.split(".");
  if (!userId || !prazo || !dado || Number(prazo) < Date.now()) return null;
  return dado === (await selo(`${userId}.${prazo}`)) ? userId : null;
}

async function pedirToken(campos: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), ...campos }),
  });
  return { ok: r.ok, dados: await r.json().catch(() => ({})) };
}

const google = (token: string, metodo: string, caminho: string, corpo?: unknown) =>
  fetch(API + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });

async function sincronizar(sb: SupabaseClient, l: Ligacao): Promise<void> {
  const marcarCaida = () => sb.from("google_ligacoes").update({ estado: "caiu" }).eq("user_id", l.user_id);

  const { data: membro } = await sb.from("membros").select("empresa_id, empresas(suspensa)").eq("user_id", l.user_id).maybeSingle();
  const m = membro as { empresa_id: string; empresas?: { suspensa: boolean } } | null;
  if (!m || m.empresas?.suspensa) return; // sem acesso ao Cockpit: nada sai
  const { count } = await sb.from("membros").select("user_id", { count: "exact", head: true }).eq("empresa_id", m.empresa_id);

  const { data: linhas, error: e1 } = await sb.from("google_eventos").select("tarefa_id, assinatura").eq("user_id", l.user_id);
  if (e1) throw e1;
  const enviadas = new Map((linhas ?? []).map((x: { tarefa_id: string; assinatura: string }) => [x.tarefa_id, x.assinatura]));

  // Recentes e futuras, mais as que já estão no Google. Sempre filtradas pela empresa do consultor.
  const opcoes = lerOpcoes(l.opcoes);
  const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const base = () => sb.from("tarefas").select(COLUNAS).eq("empresa_id", m.empresa_id);
  const todas = new Map<string, Tarefa>();
  for (let de = 0; de < 10_000; de += 1000) {
    let q = base().gte("inicio", desde);
    if (!opcoes.tarefas) q = q.or("tipo.eq.evento,google_incluir.eq.true"); // sem a opção, as tarefas soltas nem se leem
    const r = await q.order("inicio").order("id").range(de, de + 999);
    if (r.error) throw r.error;
    for (const t of r.data as Tarefa[]) todas.set(t.id, t);
    if (r.data.length < 1000) break;
  }
  const ids = [...enviadas.keys()].filter((id) => !todas.has(id));
  for (let i = 0; i < ids.length; i += 100) {
    const r = await base().in("id", ids.slice(i, i + 100));
    if (r.error) throw r.error; // sem saber se a tarefa existe, não se apaga nada
    for (const t of r.data as Tarefa[]) todas.set(t.id, t);
  }

  const minhas = [...todas.values()].filter((t) => eDoConsultor(t, l.user_id, count ?? 0));

  // Telefone do cliente na descrição, só se o consultor o pediu.
  const telefones = new Map<string, string>();
  if (opcoes.telefone) {
    const contactos = [...new Set(minhas.map((t) => t.contacto_id).filter(Boolean))] as string[];
    const numero = new Map<string, string>();
    for (let i = 0; i < contactos.length; i += 100) {
      const r = await sb.from("contactos").select("id, telemovel").eq("empresa_id", m.empresa_id).in("id", contactos.slice(i, i + 100));
      if (r.error) throw r.error;
      for (const c of r.data as { id: string; telemovel: string | null }[]) if (c.telemovel) numero.set(c.id, c.telemovel);
    }
    for (const t of minhas) if (t.contacto_id && numero.has(t.contacto_id)) telefones.set(t.id, numero.get(t.contacto_id)!);
  }

  const { gravar, apagar } = planear(minhas, enviadas, opcoes, telefones);

  if (gravar.length || apagar.length) {
    const t = await pedirToken({ grant_type: "refresh_token", refresh_token: l.refresh_token });
    if (!t.ok) {
      if (t.dados.error === "invalid_grant") await marcarCaida(); // o consultor retirou o acesso no Google
      return;
    }
    const token = t.dados.access_token as string;
    const eventos = `/calendars/${encodeURIComponent(l.calendario_id)}/events`;

    for (const v of gravar.slice(0, 50)) {
      const corpo = corpoEvento(v, opcoes, telefones.get(v.id));
      let r = await google(token, "PUT", `${eventos}/${corpo.id}`, corpo);
      if (r.status === 404) r = await google(token, "POST", eventos, corpo);
      if (r.status === 404) return void (await marcarCaida()); // o calendário "Visitas Cockpit" foi apagado
      if (!r.ok) {
        console.error("google gravar", r.status);
        continue; // fica por enviar: tenta no próximo minuto
      }
      await sb.from("google_eventos").upsert({ user_id: l.user_id, tarefa_id: v.id, assinatura: assinatura(v, opcoes, telefones.get(v.id)) });
    }
    for (const id of apagar.slice(0, 50)) {
      const r = await google(token, "DELETE", `${eventos}/${idEvento(id)}`);
      if (r.ok || r.status === 404 || r.status === 410) await sb.from("google_eventos").delete().eq("user_id", l.user_id).eq("tarefa_id", id);
      else console.error("google apagar", r.status);
    }
  }
  await sb.from("google_ligacoes").update({ sincronizada_em: new Date().toISOString() }).eq("user_id", l.user_id);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const configurado = !!env("GOOGLE_CLIENT_ID") && !!env("GOOGLE_CLIENT_SECRET");

  // Regresso do Google.
  if (req.method === "GET") {
    const q = new URL(req.url).searchParams;
    const userId = configurado ? await lerState(q.get("state") ?? "") : null;
    const code = q.get("code");
    if (!userId || !code) return voltar("erro");
    const t = await pedirToken({ grant_type: "authorization_code", code, redirect_uri: REGRESSO });
    if (!t.ok || !t.dados.refresh_token || !String(t.dados.scope).includes(PERMISSAO)) return voltar("erro");
    const r = await google(t.dados.access_token, "POST", "/calendars", { summary: "Visitas Cockpit", timeZone: "Europe/Lisbon" });
    if (!r.ok) return voltar("erro");
    const { data: antiga } = await sb.from("google_ligacoes").select("opcoes").eq("user_id", userId).maybeSingle();
    const ligacao = { user_id: userId, refresh_token: t.dados.refresh_token, calendario_id: (await r.json()).id as string, opcoes: antiga?.opcoes ?? {} };
    await sb.from("google_ligacoes").delete().eq("user_id", userId); // voltar a ligar começa do zero
    const { error } = await sb.from("google_ligacoes").insert(ligacao);
    if (error) return voltar("erro");
    await sincronizar(sb, ligacao).catch((e) => console.error("primeiro acerto", e?.message));
    return voltar("ligado");
  }

  if (req.method !== "POST") return responder({ erro: "Usar POST." }, 405);

  // Acerto de todas as ligações.
  const segredo = req.headers.get("x-cron-secret");
  if (segredo !== null) {
    if (!env("CRON_SECRET") || segredo !== env("CRON_SECRET")) return responder({ erro: "Não autorizado." }, 401);
    const { data } = await sb.from("google_ligacoes").select("user_id, refresh_token, calendario_id, opcoes").eq("estado", "ativa");
    let falhas = 0;
    for (const l of (data ?? []) as Ligacao[]) {
      await sincronizar(sb, l).catch((e) => {
        falhas++;
        console.error("acerto", e?.message);
      });
    }
    return responder({ ligacoes: data?.length ?? 0, falhas });
  }

  // Pedidos da app.
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  const { data: sessao } = await sb.auth.getUser(jwt);
  const user = sessao?.user;
  if (!user) return responder({ erro: "Sessão inválida." }, 401);
  const { data: membro } = await sb.from("membros").select("empresa_id").eq("user_id", user.id).maybeSingle();
  if (!membro) return responder({ erro: "Sem acesso." }, 403);
  const { acao } = await req.json().catch(() => ({ acao: "" }));

  if (acao === "ligar") {
    if (!configurado) return responder({ erro: "A ligação ao Google ainda não está configurada." }, 503);
    const prazo = Date.now() + 600_000;
    const q = new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      redirect_uri: REGRESSO,
      response_type: "code",
      scope: PERMISSAO,
      access_type: "offline",
      prompt: "consent",
      state: `${user.id}.${prazo}.${await selo(`${user.id}.${prazo}`)}`,
    });
    return responder({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` });
  }

  if (acao === "desligar") {
    const { data: l } = await sb.from("google_ligacoes").select("refresh_token").eq("user_id", user.id).maybeSingle();
    if (l) await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token: l.refresh_token }) }).catch(() => {});
    const { error } = await sb.from("google_ligacoes").delete().eq("user_id", user.id);
    return error ? responder({ erro: "Não foi possível desligar." }, 500) : responder({ ok: true });
  }

  return responder({ erro: "Pedido desconhecido." }, 400);
});
