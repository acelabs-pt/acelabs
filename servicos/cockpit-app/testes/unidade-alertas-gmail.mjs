// A rotina do Gmail (integracoes/alertas-gmail.gs) em Node, com o Gmail, o Cockpit e as propriedades simulados. Prova que:
//   - os alertas lidos ficam marcados e a rotina avança; um email com problema só dele é posto de parte e a fila segue;
//   - com o Cockpit em baixo (ou o segredo errado) nada avança nem se perde, e à 3.ª volta seguida vai um email de aviso;
//   - o aviso das zonas sem alertas sai uma vez e não se repete na mesma semana;
//   - a limpeza só põe no lixo as mensagens antigas, nunca um alerta recente da mesma conversa.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const pasta = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const codigo = readFileSync(path.join(pasta, "integracoes", "alertas-gmail.gs"), "utf8");
const out = [];
const ok = (nome, cond, extra = "") => out.push(`${cond ? "OK   " : "FALHA"} ${nome}${extra ? ": " + extra : ""}`);
const DIA = 864e5;

function mundo({ respostas = [], zonas = [], mensagens = [], portais = undefined } = {}) {
  const props = new Map([["COCKPIT_URL", "https://cockpit.acelabs.pt/api/mercado/recolher"], ["MERCADO_SEGREDO", "x".repeat(40)]]);
  const enviados = [];
  const pedidos = [];
  const etiquetas = new Map(); // conversa -> Set
  const conversas = new Map();
  for (const m of mensagens) {
    if (!conversas.has(m.conversa)) conversas.set(m.conversa, []);
    conversas.get(m.conversa).push(m);
    m.lixo = false;
  }
  const conv = (id) => ({
    id,
    getMessages: () => conversas.get(id).map(msg),
    addLabel: (l) => { if (!etiquetas.has(id)) etiquetas.set(id, new Set()); etiquetas.get(id).add(l.nome); },
  });
  const msg = (m) => ({
    getDate: () => new Date(m.data),
    getBody: () => m.html ?? "<p>x</p>",
    getFrom: () => m.de ?? "idealista <noreply@idealista.pt>",
    getSubject: () => m.assunto ?? "alerta",
    getThread: () => conv(m.conversa),
    isInTrash: () => m.lixo,
    moveToTrash: () => { m.lixo = true; },
  });
  let fila = [...respostas];
  const ctx = {
    console: { log() {}, warn() {} },
    Date, JSON, Math, Number, String,
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (props.has(k) ? props.get(k) : null),
      setProperty: (k, v) => props.set(k, String(v)),
      setProperties: (o) => Object.entries(o).forEach(([k, v]) => props.set(k, v)),
      deleteProperty: (k) => props.delete(k),
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    GmailApp: {
      search: (q, inicio = 0, max = 500) => {
        if (q.startsWith("in:spam")) return [];
        if (q.startsWith("label:cockpit-lido")) {
          const dias = Number(q.match(/older_than:(\d+)d/)[1]);
          return [...conversas.keys()].filter((id) => etiquetas.get(id)?.has("Cockpit/lido") && conversas.get(id).some((m) => !m.lixo && m.data < Date.now() - dias * DIA)).map(conv);
        }
        const depois = Number(q.match(/after:(\d+)/)[1]) * 1000;
        return [...conversas.keys()].filter((id) => conversas.get(id).some((m) => !m.lixo && m.data > depois && /idealista|imovirtual/.test(m.de ?? "idealista"))).slice(inicio, inicio + max).map(conv);
      },
      getUserLabelByName: (n) => ({ nome: n }),
      createLabel: (n) => ({ nome: n }),
    },
    UrlFetchApp: { fetch: (url, o) => {
      pedidos.push(url);
      if (url.endsWith("/zonas")) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ zonas, portais_parados: portais }) };
      const r = fila.length ? fila.shift() : 200;
      if (r === "erro") throw new Error("Timeout");
      return { getResponseCode: () => r, getContentText: () => (r === 200 ? JSON.stringify({ lidos: 2, novos: 2 }) : "{\"erro\":\"x\"}") };
    } },
    MailApp: { sendEmail: (para, assunto, corpo) => enviados.push({ para, assunto, corpo }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => "alertas@example.com" }) },
    Utilities: { formatDate: (d) => d.toISOString().slice(0, 16) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);
  return { ctx, props, enviados, pedidos, etiquetas, conversas, recolher: () => vm.runInContext("recolher()", ctx), mudarRespostas: (r) => (fila = [...r]) };
}

const agora = Date.now();
// 1. Dois alertas lidos: etiqueta lido, ULTIMO avança, zonas verificadas e avisadas
let w = mundo({ mensagens: [{ conversa: "a", data: agora - 3600e3 }, { conversa: "b", data: agora - 1800e3 }], zonas: [{ distrito: "Braga", concelho: "Braga", compradores: 6, empresas: 2 }] });
w.recolher();
ok("dois alertas: ambos marcados como lidos", w.etiquetas.get("a")?.has("Cockpit/lido") && w.etiquetas.get("b")?.has("Cockpit/lido"));
ok("dois alertas: ULTIMO no mais recente", Number(w.props.get("ULTIMO")) === agora - 1800e3);
ok("zonas: um email a pedro@acelabs.pt", w.enviados.length === 1 && w.enviados[0].para === "pedro@acelabs.pt" && /Braga/.test(w.enviados[0].corpo), JSON.stringify(w.enviados.map((e) => e.assunto)));
ok("zonas: link do idealista", /idealista\.pt\/comprar-casas\/braga\//.test(w.enviados[0]?.corpo ?? ""));
w.recolher();
ok("zonas: na mesma hora não volta a perguntar", w.pedidos.filter((u) => u.endsWith("/zonas")).length === 1);
w.props.set("ZONAS_VERIFICADAS", String(agora - 2 * 3600e3));
w.recolher();
ok("zonas: uma hora depois pergunta, mas não repete o aviso na mesma semana", w.pedidos.filter((u) => u.endsWith("/zonas")).length === 2 && w.enviados.length === 1);

// 1b. Portal calado: um email por portal, no máximo um por dia; sem lista (Cockpit antigo) não faz nada
w = mundo({ mensagens: [{ conversa: "a", data: agora - 3600e3 }], portais: [{ portal: "olx", ultimo_em: new Date(agora - 2 * 864e5).toISOString() }] });
w.recolher();
const avisoPortal = w.enviados.find((e) => /deixou de mandar alertas/.test(e.assunto));
ok("portal calado: um email a dizer que o olx deixou de mandar alertas", !!avisoPortal && /olx/.test(avisoPortal.assunto) && avisoPortal.para === "pedro@acelabs.pt", JSON.stringify(w.enviados.map((e) => e.assunto)));
w.props.set("ZONAS_VERIFICADAS", String(agora - 2 * 3600e3));
w.recolher();
ok("portal calado: no mesmo dia não repete", w.enviados.filter((e) => /deixou de mandar/.test(e.assunto)).length === 1);
w = mundo({ mensagens: [{ conversa: "a", data: agora - 3600e3 }], portais: null });
w.recolher();
ok("portal calado: sem lista do Cockpit, nenhum email", !w.enviados.some((e) => /deixou de mandar/.test(e.assunto)));

// 2. Email posto de parte (422 e 413) não pára a fila
w = mundo({ respostas: [422, 413, 200], mensagens: [{ conversa: "a", data: agora - 3e6 }, { conversa: "b", data: agora - 2e6 }, { conversa: "c", data: agora - 1e6 }] });
w.recolher();
ok("422 e 413: postos de parte e a fila segue", w.etiquetas.get("a")?.has("Cockpit/sem anúncios") && w.etiquetas.get("b")?.has("Cockpit/sem anúncios") && w.etiquetas.get("c")?.has("Cockpit/lido"));
ok("422 e 413: ULTIMO chega ao fim", Number(w.props.get("ULTIMO")) === agora - 1e6);

// 3. Cockpit em baixo: pára, não avança, conta falhas e avisa à 3.ª
w = mundo({ respostas: [500], mensagens: [{ conversa: "a", data: agora - 3e6 }, { conversa: "b", data: agora - 2e6 }] });
w.recolher();
ok("500: não avança o ULTIMO", !w.props.has("ULTIMO"));
ok("500: sem etiqueta", !w.etiquetas.has("a"));
ok("500: não pergunta as zonas nessa volta", !w.pedidos.some((u) => u.endsWith("/zonas")));
ok("500: uma falha, sem email ainda", w.props.get("FALHAS") === "1" && w.enviados.length === 0);
w.mudarRespostas([401]); w.recolher();
w.mudarRespostas(["erro"]); w.recolher();
ok("3.ª falha seguida (401, timeout): um email de aviso", w.props.get("FALHAS") === "3" && w.enviados.length === 1 && /a falhar/.test(w.enviados[0].assunto), JSON.stringify(w.enviados.map((e) => e.assunto)));
w.mudarRespostas([500]); w.recolher();
ok("4.ª falha: não repete o email", w.enviados.length === 1);
w.mudarRespostas([200, 200]); w.recolher();
ok("depois volta: tudo enviado, contagem a zero", Number(w.props.get("ULTIMO")) === agora - 2e6 && !w.props.has("FALHAS"));

// 4. Limpeza: só as mensagens antigas da conversa vão para o lixo
w = mundo({ mensagens: [{ conversa: "d", data: agora - 40 * DIA }, { conversa: "d", data: agora - 1e6 }] });
w.props.set("ULTIMO", String(agora - 50 * DIA));
w.recolher();
const [velha, nova] = w.conversas.get("d");
ok("limpeza: a mensagem de 40 dias vai para o lixo", velha.lixo === true);
ok("limpeza: a de hoje fica", nova.lixo === false);

// 5. Só o endereço verdadeiro conta: o nome que o remetente escolhe não chega
w = mundo({ mensagens: [
  { conversa: "falso", data: agora - 5e6, de: '"idealista.pt" <alguem@gmail.com>' },
  { conversa: "parecido", data: agora - 4e6, de: "alertas <x@falsoidealista.pt>" },
  { conversa: "disfarce", data: agora - 3e6, de: '"x <a@idealista.pt>" <alguem@gmail.com>' },
  { conversa: "sub", data: agora - 2e6, de: "idealista <alertas@mail.idealista.pt>" },
  { conversa: "simples", data: agora - 1e6, de: "noreply@imovirtual.com" },
] });
w.recolher();
const lidas = [...w.etiquetas.keys()].sort().join();
ok("remetente: só passam os endereços dos portais (com subdomínios)", lidas === "simples,sub", lidas);
ok("remetente: os falsos não chegam ao Cockpit", w.pedidos.filter((u) => u.endsWith("/recolher")).length === 2);

// 6. Mais de 100 conversas por ler (depois de uma paragem): vão todas
w = mundo({ mensagens: Array.from({ length: 230 }, (_, i) => ({ conversa: "c" + i, data: agora - (230 - i) * 1000 })) });
w.recolher();
ok("230 conversas por ler: vão as 230", w.pedidos.filter((u) => u.endsWith("/recolher")).length === 230);

// 7. Sem tempo na volta: pára sem perder nada
w = mundo({ mensagens: [{ conversa: "a", data: agora - 1e6 }] });
vm.runInContext("MINUTOS_POR_VOLTA = -1", w.ctx);
w.recolher();
ok("sem tempo: não avança o ULTIMO nem marca", !w.props.has("ULTIMO") && !w.etiquetas.size);

console.log(out.join("\n"));
