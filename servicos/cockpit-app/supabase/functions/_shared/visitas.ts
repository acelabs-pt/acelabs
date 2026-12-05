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

/** Vai para o Google: as visitas, e o que o consultor juntou à mão com "Adicionar ao Google Calendar". */
export const vaiParaGoogle = (t: TarefaVisita) => eVisita(t) || (!!t.google_incluir && !!t.inicio && !t.nao_feita_em);

/** De quem é: de quem a criou. Sem autor (tarefas antigas), só se a empresa tiver uma única pessoa. */
export function eDoConsultor(t: TarefaVisita, userId: string, membrosDaEmpresa: number): boolean {
  return t.criado_por ? t.criado_por === userId : membrosDaEmpresa === 1;
}

export const assinatura = (t: TarefaVisita) => JSON.stringify([t.titulo, t.inicio, t.fim]);

/**
 * tarefas: as recentes e futuras, mais todas as que já estão no Google (para uma visita antiga não ser apagada só por ter
 * saído da janela). enviadas: tarefa_id -> assinatura do que está no Google.
 */
export function planear(tarefas: TarefaVisita[], enviadas: Map<string, string>) {
  const visitas = new Map(tarefas.filter(vaiParaGoogle).map((t) => [t.id, t]));
  const gravar = [...visitas.values()].filter((t) => enviadas.get(t.id) !== assinatura(t));
  const apagar = [...enviadas.keys()].filter((id) => !visitas.has(id));
  return { gravar, apagar };
}

/** O identificador do evento sai do da tarefa: repetir um envio nunca cria duplicados. */
export const idEvento = (tarefaId: string) => tarefaId.replace(/-/g, "").toLowerCase();

export function corpoEvento(t: TarefaVisita) {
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
    description: "Do Cockpit. As alterações fazem-se no Cockpit.",
    start: diaInteiro ? { date: dia } : { dateTime: inicio.toISOString() },
    end: diaInteiro ? { date: seguinte } : { dateTime: fim.toISOString() },
  };
}
