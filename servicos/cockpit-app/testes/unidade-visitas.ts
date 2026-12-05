// O que passa para o Google Calendar (supabase/functions/_shared/visitas.ts), sem rede.
import { assinatura, corpoEvento, eDoConsultor, eVisita, planear, vaiParaGoogle, type TarefaVisita } from "../supabase/functions/_shared/visitas";

const falhas: string[] = [];
const ok = (nome: string, cond: boolean) => {
  console.log(`${cond ? "OK   " : "FALHA"} ${nome}`);
  if (!cond) falhas.push(nome);
};
const t = (x: Partial<TarefaVisita>): TarefaVisita => ({
  id: "11111111-2222-3333-4444-555555555555", titulo: "Visita: T2 (Ana)", tipo: "evento",
  inicio: "2026-12-11T13:30:00Z", fim: null, nao_feita_em: null, criado_por: null, ...x,
});

ok("visita marcada conta", eVisita(t({})));
ok("visita escrita à mão conta", eVisita(t({ titulo: "visita ao T3" })));
ok("escritura não conta", !eVisita(t({ titulo: "Escritura Maria e João" })));
ok("tarefa 'Propor visita' não conta", !eVisita(t({ tipo: "tarefa", titulo: "Propor visita a Ana" })));
ok("visita não feita não conta", !eVisita(t({ nao_feita_em: "2026-12-01T00:00:00Z" })));
ok("de quem a criou", eDoConsultor(t({ criado_por: "a" }), "a", 3) && !eDoConsultor(t({ criado_por: "b" }), "a", 1));
ok("sem autor só com uma pessoa na empresa", eDoConsultor(t({}), "a", 1) && !eDoConsultor(t({}), "a", 2));

const v = t({});
ok("visita nova é enviada", planear([v], new Map()).gravar.length === 1);
ok("sem mudanças não se faz nada", planear([v], new Map([[v.id, assinatura(v)]])).gravar.length === 0);
ok("mudar a hora volta a enviar", planear([t({ inicio: "2026-12-12T09:00:00Z" })], new Map([[v.id, assinatura(v)]])).gravar.length === 1);
ok("apagada no Cockpit sai do Google", planear([], new Map([[v.id, "x"]])).apagar[0] === v.id);
const c = corpoEvento(v);
ok("identificador aceite pelo Google", /^[a-v0-9]{5,}$/.test(c.id));
ok("sem fim dura 1 hora", c.end.dateTime === "2026-12-11T14:30:00.000Z");

const follow = t({ tipo: "tarefa", titulo: "Follow up com o proprietário: T1" });
ok("follow up não vai sozinho", !vaiParaGoogle(follow));
ok("follow up juntado à mão vai", vaiParaGoogle({ ...follow, google_incluir: true }));
ok("tarefa sem fim dura 15 minutos", corpoEvento(follow).end.dateTime === "2026-12-11T13:45:00.000Z");
const dia = corpoEvento({ ...follow, inicio: "2026-12-11T00:00:00Z" });
ok("dia inteiro", dia.start.date === "2026-12-11" && dia.end.date === "2026-12-12");

if (falhas.length) process.exit(1);
