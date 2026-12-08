// Mostra a base imoveis_mercado da app local (com a chave de serviço do backend falso).
import { SERVICO, URL_LOCAL } from "./supabase-local.mjs";
const r = await fetch(`${URL_LOCAL}/rest/v1/imoveis_mercado?select=id_portal,titulo,preco,preco_anterior,tipo_imovel,tipologia,distrito,concelho,freguesia,anunciante&order=id_portal`, {
  headers: { apikey: SERVICO, authorization: `Bearer ${SERVICO}` },
});
for (const i of await r.json()) console.log([i.id_portal, i.tipo_imovel, i.tipologia, i.preco, i.preco_anterior ?? "", `${i.concelho}/${i.freguesia ?? "-"}`, i.anunciante ?? ""].join(" | "));
process.exit(0);
