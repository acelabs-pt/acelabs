// "Enviar" um anúncio do mercado fica também na lista de imóveis do comprador (como quando se cola o link à mão),
// para contar nos enviados e se poder marcar a visita e a proposta. Desfazer apaga só o que este envio criou.
import { concluirTarefasSemanais } from "@/lib/comprador";
import { hojeISO } from "@/lib/datas";
import type { ImovelMercado } from "@/lib/mercado";
import { sbBrowser } from "@/lib/supabase-browser";

export async function registarEnvio(compradorId: string, i: Pick<ImovelMercado, "link" | "titulo" | "preco">): Promise<{ anular: () => Promise<void> }> {
  const sb = sbBrowser();
  const nada = { anular: async () => {} };
  const { data: ja } = await sb.from("comprador_imoveis").select("id, enviado_em").eq("comprador_id", compradorId).eq("link", i.link).limit(1);
  const linha = ja?.[0];
  if (linha?.enviado_em) return nada;
  // como ao colar o link na ficha: um lead passa a "Imóveis enviados"
  const avancar = async () => {
    const { data } = await sb.from("compradores").update({ estado: "imoveis_enviados", estado_desde: new Date().toISOString() }).eq("id", compradorId).eq("estado", "lead_qualificada").select("id");
    return async () => {
      if (data?.length) await sb.from("compradores").update({ estado: "lead_qualificada" }).eq("id", compradorId).eq("estado", "imoveis_enviados");
    };
  };
  if (linha) {
    await sb.from("comprador_imoveis").update({ enviado_em: hojeISO() }).eq("id", linha.id);
    await concluirTarefasSemanais(compradorId, "enviar");
    const voltar = await avancar();
    return {
      anular: async () => {
        await sb.from("comprador_imoveis").update({ enviado_em: null }).eq("id", linha.id);
        await voltar();
      },
    };
  }
  const descricao = [i.titulo, i.preco ? `${Math.round(i.preco).toLocaleString("pt-PT")} €` : null].filter(Boolean).join(" - ") || null;
  const { data: nova, error } = await sb.from("comprador_imoveis").insert({ comprador_id: compradorId, link: i.link, descricao, enviado_em: hojeISO() }).select("id").single();
  if (error || !nova) return nada;
  await concluirTarefasSemanais(compradorId, "enviar");
  const voltar = await avancar();
  return {
    anular: async () => {
      await sb.from("comprador_imoveis").delete().eq("id", nova.id);
      await voltar();
    },
  };
}
