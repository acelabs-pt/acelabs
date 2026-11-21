import { CANAIS, ROTULO_CANAL, ROTULO_ESTADO_LEAD, ROTULO_SEGMENTO, type EstadoLead, type Lead, type Segmento } from "@/lib/comercial";
import { ROTULO_PRODUTO, type Produto, type Socio } from "@/lib/tipos";
import { campo, rotulo } from "./ui";

const cents = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

/** Campos de um lead (novo ou a editar). Num lead novo, sem valores escritos, a Torre usa os preços do plano. */
export default function CamposLead({ l, socios, socioAtual }: { l?: Lead; socios: Socio[]; socioAtual?: string }) {
  const id = l?.id ?? "novo";
  const c = (k: string) => `${k}-${id}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
      {l && <input type="hidden" name="id" value={l.id} />}
      <div>
        <label htmlFor={c("nome")} className={rotulo}>Nome</label>
        <input id={c("nome")} name="nome" required defaultValue={l?.nome ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={c("empresa")} className={rotulo}>Agência ou empresa</label>
        <input id={c("empresa")} name="empresa" defaultValue={l?.empresa ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={c("segmento")} className={rotulo}>Quem é</label>
        <select id={c("segmento")} name="segmento" defaultValue={l?.segmento ?? "consultor"} className={campo}>
          {(Object.keys(ROTULO_SEGMENTO) as Segmento[]).map((k) => (
            <option key={k} value={k}>{ROTULO_SEGMENTO[k]}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={c("produto")} className={rotulo}>Produto</label>
        <select id={c("produto")} name="produto" defaultValue={l?.produto ?? "cockpit"} className={campo}>
          {(Object.keys(ROTULO_PRODUTO) as Produto[]).map((k) => (
            <option key={k} value={k}>{ROTULO_PRODUTO[k]}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={c("canal")} className={rotulo}>De onde veio</label>
        <select id={c("canal")} name="canal" defaultValue={l?.canal ?? "outbound"} className={campo}>
          {CANAIS.map((k) => (
            <option key={k} value={k}>{ROTULO_CANAL[k]}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={c("estado")} className={rotulo}>Etapa</label>
        <select id={c("estado")} name="estado" defaultValue={l?.estado ?? "novo"} className={campo}>
          {(Object.keys(ROTULO_ESTADO_LEAD) as EstadoLead[]).map((k) => (
            <option key={k} value={k}>{ROTULO_ESTADO_LEAD[k].texto}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={c("email")} className={rotulo}>Email</label>
        <input id={c("email")} name="email" type="email" defaultValue={l?.email ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={c("tel")} className={rotulo}>Telemóvel</label>
        <input id={c("tel")} name="telemovel" inputMode="tel" defaultValue={l?.telemovel ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={c("cargo")} className={rotulo}>Cargo</label>
        <input id={c("cargo")} name="cargo" placeholder="Diretor, team leader..." defaultValue={l?.cargo ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={c("localidade")} className={rotulo}>Localidade</label>
        <input id={c("localidade")} name="localidade" defaultValue={l?.localidade ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={c("utilizadores")} className={rotulo}>Utilizadores (consultores no Cockpit)</label>
        <input id={c("utilizadores")} name="utilizadores" type="number" min={1} defaultValue={l?.utilizadores ?? 1} className={`${campo} numero`} />
      </div>
      <div>
        <label htmlFor={c("dono")} className={rotulo}>Quem acompanha</label>
        <select id={c("dono")} name="dono" defaultValue={l?.dono ?? socioAtual ?? ""} className={campo}>
          <option value="">Ninguém ainda</option>
          {socios.map((s) => (
            <option key={s.id} value={s.id}>{s.nome}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={c("setup")} className={rotulo}>Arranque (EUR, uma vez)</label>
        <input id={c("setup")} name="valor_setup" inputMode="decimal" placeholder={l ? "0,00" : "Do plano"} defaultValue={cents(l?.valor_setup ?? 0)} className={`${campo} numero`} />
      </div>
      <div>
        <label htmlFor={c("mensal")} className={rotulo}>Mensalidade (EUR)</label>
        <input id={c("mensal")} name="valor_mensal" inputMode="decimal" placeholder={l ? "0,00" : "Do plano"} defaultValue={cents(l?.valor_mensal ?? 0)} className={`${campo} numero`} />
      </div>
      <div>
        <label htmlFor={c("passo")} className={rotulo}>Próximo passo</label>
        <input id={c("passo")} name="proximo_passo" placeholder="Ligar, enviar proposta, demo..." defaultValue={l?.proximo_passo ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={c("quando")} className={rotulo}>Quando</label>
        <input id={c("quando")} name="proximo_em" type="date" defaultValue={l?.proximo_em ?? ""} className={campo} />
      </div>
      {l && (
        <div className="sm:col-span-2">
          <label htmlFor={c("perda")} className={rotulo}>Porque se perdeu (se se perdeu)</label>
          <input id={c("perda")} name="motivo_perda" placeholder="Preço, já usa outro CRM, sem tempo..." defaultValue={l.motivo_perda ?? ""} className={campo} />
        </div>
      )}
      <div className="sm:col-span-2">
        <label htmlFor={c("notas")} className={rotulo}>Notas</label>
        <textarea id={c("notas")} name="notas" rows={3} defaultValue={l?.notas ?? ""} className={campo} />
      </div>
    </div>
  );
}
