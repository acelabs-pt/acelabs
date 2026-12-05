// O que vai para o Google Calendar e o que falta fazer lá. Sem rede nem base de dados, para se testar à parte.

export type TarefaVisita = {
  id: string;
  titulo: string;
  tipo: string;
  inicio: string | null;
  fim: string | null;
  nao_feita_em: string | null;
  criado_por: string | null;
  google_incluir?: boolean | null;
};

/** Visita: marcação com hora cujo título começa por "Visita" (as automáticas e as escritas à mão). */
export function eVisita(t: TarefaVisita): boolean {
  return t.tipo === "evento" && !!t.inicio && !t.nao_feita_em && /^\s*visita\b/i.test(t.titulo);
}

/** O que o consultor escolheu em Conta. Aviso em minutos antes (0 = sem aviso do Google). */
export type Opcoes = { visitas: boolean; escrituras: boolean; marcacoes: boolean; tarefas: boolean; aviso: number; telefone: boolean };
export const OPCOES: Opcoes = { visitas: true, escrituras: false, marcacoes: false, tarefas: false, aviso: 0, telefone: false };
export const lerOpcoes = (o: unknown): Opcoes => ({ ...OPCOES, ...(o && typeof o === "object" ? (o as Partial<Opcoes>) : {}) });

/** Passa sozinha, pela categoria: visita, escritura ou CPCV, outra marcação, ou tarefa. */
export function vaiSozinha(t: TarefaVisita, o: Opcoes = OPCOES): boolean {
  if (!t.inicio || t.nao_feita_em) return false;
  if (t.tipo !== "evento") return o.tarefas;
  if (eVisita(t)) return o.visitas;
  if (/\b(escritura|cpcv)\b/i.test(t.titulo)) return o.escrituras;
  return o.marcacoes;
}

/** Vai para o Google: o que passa sozinho e o que o consultor juntou à mão com "Adicionar ao Google Calendar". */
export const vaiParaGoogle = (t: TarefaVisita, o: Opcoes = OPCOES) => vaiSozinha(t, o) || (!!t.google_incluir && !!t.inicio && !t.nao_feita_em);

/** De quem é: de quem a criou. Sem autor (tarefas antigas), só se a empresa tiver uma única pessoa. */
export function eDoConsultor(t: TarefaVisita, userId: string, membrosDaEmpresa: number): boolean {
  return t.criado_por ? t.criado_por === userId : membrosDaEmpresa === 1;
}

export const assinatura = (t: TarefaVisita, o: Opcoes = OPCOES, telefone = "") =>
  JSON.stringify([t.titulo, t.inicio, t.fim, o.aviso, o.telefone ? telefone : ""]);

/**
 * tarefas: as recentes e futuras, mais todas as que já estão no Google (para uma visita antiga não ser apagada só por ter
 * saído da janela). enviadas: tarefa_id -> assinatura do que está no Google.
 */
export function planear(tarefas: TarefaVisita[], enviadas: Map<string, string>, o: Opcoes = OPCOES, telefones = new Map<string, string>()) {
  const visitas = new Map(tarefas.filter((t) => vaiParaGoogle(t, o)).map((t) => [t.id, t]));
  const gravar = [...visitas.values()].filter((t) => enviadas.get(t.id) !== assinatura(t, o, telefones.get(t.id)));
  const apagar = [...enviadas.keys()].filter((id) => !visitas.has(id));
  return { gravar, apagar };
}

/** O identificador do evento sai do da tarefa: repetir um envio nunca cria duplicados. */
export const idEvento = (tarefaId: string) => tarefaId.replace(/-/g, "").toLowerCase();

export function corpoEvento(t: TarefaVisita, o: Opcoes = OPCOES, telefone = "") {
  const inicio = new Date(t.inicio!);
  const fim = t.fim ? new Date(t.fim) : new Date(inicio.getTime() + (t.tipo === "evento" ? 60 : 15) * 60_000);
  // Meia-noite de Lisboa sem fim: é uma tarefa de dia inteiro.
  const lisboa = (d: Date) => d.toLocaleString("sv-SE", { timeZone: "Europe/Lisbon" });
  const diaInteiro = !t.fim && lisboa(inicio).endsWith("00:00:00");
  const dia = lisboa(inicio).slice(0, 10);
  const seguinte = new Date(Date.parse(dia) + 86_400_000).toISOString().slice(0, 10);
  return {
    id: idEvento(t.id),
    status: "confirmed",
    summary: t.titulo,
    description: (o.telefone && telefone ? `Telefone: ${telefone}\n` : "") + "Do Cockpit. As alterações fazem-se no Cockpit.",
    reminders: { useDefault: false, overrides: o.aviso > 0 ? [{ method: "popup", minutes: o.aviso }] : [] },
    start: diaInteiro ? { date: dia } : { dateTime: inicio.toISOString() },
    end: diaInteiro ? { date: seguinte } : { dateTime: fim.toISOString() },
  };
}
