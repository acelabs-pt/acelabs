// Carregadores dos dados de cada separador (CRM, Calendário, Angariações), partilhados entre a própria página e o
// pré-aquecimento (components/Precarregar.tsx). Cada um guarda o resultado em lib/cacheEcra.ts.
// Se a página abre enquanto o pré-aquecimento ainda está a meio, apanha o mesmo pedido em curso em vez de fazer outro.
import { sbBrowser } from "@/lib/supabase-browser";
import { todas } from "@/lib/todas";
import { guardarEcra } from "@/lib/cacheEcra";
import { contar, type Comprador, type Contagens, type ImovelComprador } from "@/lib/comprador";
import type { Proprietario } from "@/lib/proprietario";
import type { Angariacao } from "@/lib/angariacao";
import type { Tarefa } from "@/lib/types";
import type { Local } from "@/lib/localizacoes";
import { carregarResumo, type ResumoAng } from "@/lib/resumoAngariacoes";
import { contarNovasPorComprador } from "@/lib/oportunidades";
import { ultimosContactos } from "@/lib/contactos";
import { inicioDaSemana, inicioDoDia, somarDias } from "@/lib/datas";

export type EcraCompradores = {
  compradores: Comprador[];
  contagens: Record<string, Contagens>;
  novas: Record<string, number>;
  zonas: Record<string, Local[]>;
  ultimos: Record<string, string>;
};
export type ProximaAcao = { titulo: string; inicio: string };
export type EcraProprietarios = { props: Proprietario[]; proximas: Record<string, ProximaAcao> };
export type EcraAngariacoes = { lista: Angariacao[]; resumo: Record<string, ResumoAng> };

// Resultado: os dados, ou a mensagem de erro (string).
// `novo`: depois de gravar alguma coisa, não aproveita um pedido que já ia a meio (começou antes da alteração).
type Res<T> = T | string;

const emCurso = new Map<string, Promise<unknown>>();
function partilhado<T>(chave: string, fn: () => Promise<Res<T>>, novo = false): Promise<Res<T>> {
  const ja = emCurso.get(chave) as Promise<Res<T>> | undefined;
  if (ja && !novo) return ja;
  const p = fn().finally(() => {
    if (emCurso.get(chave) === p) emCurso.delete(chave);
  });
  emCurso.set(chave, p);
  return p;
}

export function carregarCompradores(): Promise<Res<EcraCompradores>> {
  return partilhado("compradores", async () => {
    const sb = sbBrowser();
    const [{ data: cs, error: e1 }, { data: imoveis, error: e2 }, { data: zs }, nv, ul] = await Promise.all([
      todas((de, ate) => sb.from("compradores").select("*, contactos(*)").order("created_at", { ascending: false }).order("id").range(de, ate)),
      todas((de, ate) => sb.from("comprador_imoveis").select("*").order("id").range(de, ate)),
      todas<{ comprador_id: string; distrito: string; concelho: string | null; freguesia: string | null }>((de, ate) =>
        sb.from("comprador_zonas").select("comprador_id, distrito, concelho, freguesia").order("id").range(de, ate)
      ),
      contarNovasPorComprador(),
      ultimosContactos(),
    ]);
    if (e1 || e2) return "Não foi possível carregar os compradores.";
    const lista = cs as unknown as Comprador[];
    const porComprador: Record<string, ImovelComprador[]> = {};
    for (const i of (imoveis ?? []) as ImovelComprador[]) (porComprador[i.comprador_id] ??= []).push(i);
    const contagens: Record<string, Contagens> = {};
    for (const c of lista) contagens[c.id] = contar(porComprador[c.id] ?? []);
    // todas as zonas de cada comprador, para o filtro de localização (a primeira está também na ficha)
    const zonas: Record<string, Local[]> = {};
    for (const z of zs) (zonas[z.comprador_id] ??= []).push({ distrito: z.distrito, concelho: z.concelho ?? undefined, freguesia: z.freguesia ?? undefined });
    const r: EcraCompradores = { compradores: lista, contagens, novas: nv, zonas, ultimos: ul };
    guardarEcra("compradores", r);
    return r;
  });
}

export function carregarProprietarios(): Promise<Res<EcraProprietarios>> {
  return partilhado("proprietarios", async () => {
    const sb = sbBrowser();
    const [r1, r2] = await Promise.all([
      todas((de, ate) => sb.from("proprietarios").select("*, contactos(*)").order("created_at", { ascending: false }).order("id").range(de, ate)),
      todas<{ titulo: string; inicio: string; proprietario_id: string }>((de, ate) =>
        sb
          .from("tarefas")
          .select("titulo, inicio, proprietario_id")
          .not("proprietario_id", "is", null)
          .eq("feita", false)
          .not("inicio", "is", null)
          .order("inicio", { ascending: true })
          .order("id")
          .range(de, ate)
      ),
    ]);
    if (r1.error || r2.error) return "Não foi possível carregar os proprietários.";
    const proximas: Record<string, ProximaAcao> = {};
    for (const t of r2.data ?? []) {
      if (t.proprietario_id && !proximas[t.proprietario_id]) proximas[t.proprietario_id] = { titulo: t.titulo, inicio: t.inicio! };
    }
    const r: EcraProprietarios = { props: r1.data as unknown as Proprietario[], proximas };
    guardarEcra("proprietarios", r);
    return r;
  });
}

export function carregarAngariacoes(novo = false): Promise<Res<EcraAngariacoes>> {
  return partilhado("angariacoes", async () => {
    const sb = sbBrowser();
    const [r1, resumo] = await Promise.all([
      todas((de, ate) =>
        sb.from("angariacoes").select("*, proprietarios(contactos(nome))").order("created_at", { ascending: false }).order("id").range(de, ate)
      ),
      carregarResumo(),
    ]);
    if (r1.error) return "Não foi possível carregar as angariações.";
    const r: EcraAngariacoes = { lista: r1.data as unknown as Angariacao[], resumo };
    guardarEcra("angariacoes", r);
    return r;
  }, novo);
}

// Uma janela do calendário (dia, semana ou mês a contar de `ref`); a chave da memória é a mesma que o CalendarioApp lê.
export type VistaJanela = "dia" | "semana" | "mes";
export function chaveCalendario(vista: VistaJanela, ref: Date) {
  return `cal:${vista}:${ref.getTime()}`;
}
export function carregarJanelaCalendario(vista: VistaJanela, ref: Date): Promise<Res<Tarefa[]>> {
  const chave = chaveCalendario(vista, ref);
  return partilhado(chave, async () => {
    const d0 = inicioDoDia(ref);
    const ini = vista === "dia" ? d0 : vista === "semana" ? inicioDaSemana(d0) : inicioDaSemana(new Date(d0.getFullYear(), d0.getMonth(), 1));
    const fim = somarDias(ini, vista === "dia" ? 1 : vista === "semana" ? 7 : 42);
    const sb = sbBrowser();
    const { data, error } = await todas<Tarefa>((de, ate) =>
      sb
        .from("tarefas")
        .select("*", { count: "exact" })
        .eq("no_calendario", true)
        .gte("inicio", ini.toISOString())
        .lt("inicio", fim.toISOString())
        .order("inicio")
        .order("id")
        .range(de, ate)
    );
    if (error) return "Não foi possível carregar as tarefas.";
    guardarEcra(chave, data);
    return data;
  });
}
