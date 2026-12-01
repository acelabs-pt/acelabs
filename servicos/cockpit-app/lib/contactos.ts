import { sbBrowser } from "@/lib/supabase-browser";
import { todas } from "@/lib/todas";

export type Contacto = { id: string; ocorreu_em: string; observacoes: string | null };

/** Quando foi a última chamada registada a cada contacto (id do contacto -> data). Sem chamadas, o contacto não aparece. */
export async function ultimosContactos(): Promise<Record<string, string>> {
  const sb = sbBrowser();
  const r = await todas<{ contacto_id: string; ocorreu_em: string }>((de, ate) =>
    sb.from("chamadas").select("contacto_id, ocorreu_em").order("id").range(de, ate)
  );
  const out: Record<string, string> = {};
  for (const c of r.data) if (!out[c.contacto_id] || c.ocorreu_em > out[c.contacto_id]) out[c.contacto_id] = c.ocorreu_em;
  return out;
}

/** Regista uma chamada feita na data e hora indicadas. Devolve o id (para a poder desfazer) ou null se falhar. */
export async function registarChamada(contactoId: string, quando: Date, observacoes: string | null = null): Promise<string | null> {
  const { data, error } = await sbBrowser()
    .from("chamadas")
    .insert({ contacto_id: contactoId, ocorreu_em: quando.toISOString(), observacoes })
    .select("id")
    .single();
  return error || !data ? null : (data.id as string);
}

/** Regista uma chamada feita agora. Devolve o id (para a poder desfazer) ou null se falhar. */
export async function registarChamadaAgora(contactoId: string, observacoes: string | null = null): Promise<string | null> {
  const { data, error } = await sbBrowser()
    .from("chamadas")
    .insert({ contacto_id: contactoId, ocorreu_em: new Date().toISOString(), observacoes })
    .select("id")
    .single();
  return error || !data ? null : (data.id as string);
}

/** Corrige a data/hora e a nota de uma chamada já registada. */
export async function editarChamada(id: string, ocorreuEm: Date, observacoes: string | null): Promise<boolean> {
  const { error } = await sbBrowser().from("chamadas").update({ ocorreu_em: ocorreuEm.toISOString(), observacoes }).eq("id", id);
  return !error;
}

export async function apagarChamada(id: string): Promise<boolean> {
  const { error } = await sbBrowser().from("chamadas").delete().eq("id", id);
  return !error;
}

/** "hoje", "ontem", "há 5 dias", "há 3 semanas", "há 2 meses". */
export function haQuanto(iso: string): string {
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 14) return `há ${dias} dias`;
  if (dias < 60) return `há ${Math.floor(dias / 7)} semanas`;
  return `há ${Math.floor(dias / 30)} meses`;
}

// Inatividade (F6): dias desde o último contacto registado ou, sem nenhum, desde que o cliente entrou.
// Âmbar a partir de 14 dias, vermelho a partir de 30.
export const DIAS_AMBAR = 14;
export const DIAS_VERMELHO = 30;
export function corInatividade(ultimo: string | undefined, criado: string): "ambar" | "vermelho" | null {
  const ref = new Date(ultimo ?? criado).getTime();
  if (Number.isNaN(ref)) return null;
  const dias = (Date.now() - ref) / 86400000;
  return dias >= DIAS_VERMELHO ? "vermelho" : dias >= DIAS_AMBAR ? "ambar" : null;
}
/** Classe da barra fina à esquerda do cartão (vazia quando o contacto está em dia). */
export function barraInatividade(ultimo: string | undefined, criado: string): string {
  const c = corInatividade(ultimo, criado);
  return c === "vermelho" ? "border-l-4 border-l-red-500" : c === "ambar" ? "border-l-4 border-l-ambar" : "";
}
