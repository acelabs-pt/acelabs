-- Imóveis do mercado: uma base partilhada por todas as empresas, alimentada pelos emails de alerta dos portais
-- (idealista e outros), e as sugestões que cada empresa recebe para os seus compradores.
-- Correr no SQL Editor do Supabase partilhado DEPOIS da migracao_multiempresa.sql. Pode correr-se mais do que uma vez.
--
-- imoveis_mercado   uma linha por anúncio (portal + id no portal). Os membros de qualquer empresa leem; ninguém escreve
--                   pela app: só a função mercado_registar, que exige o segredo da recolha (MERCADO_SEGREDO).
--                   Sem fotos guardadas: "foto" é o endereço da miniatura que vem no email.
-- mercado_config    o resumo (sha256) do segredo da recolha. Sem regras de acesso: ninguém lê pela app.
-- sugestoes_mercado o cruzamento comprador x imóvel. É de cada empresa (isolamento normal por empresa_id).
--
-- A recolha (rota /api/mercado/recolher na Vercel) chama mercado_registar com a chave pública (anon) e o segredo:
-- assim a service_role continua fora da Vercel. Cada imóvel novo (ou que baixou de preço) é logo cruzado com os
-- compradores a procurar de TODAS as empresas, e cada sugestão nasce na empresa do comprador.
--
-- Depois de correr, guardar o segredo (o mesmo valor de MERCADO_SEGREDO na Vercel), trocando <SEGREDO>:
--   insert into mercado_config (chave, valor) values ('segredo_sha256', encode(sha256(convert_to('<SEGREDO>', 'UTF8')), 'hex'))
--   on conflict (chave) do update set valor = excluded.valor;

-- ---------------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------------
create table if not exists imoveis_mercado (
  id uuid primary key default gen_random_uuid(),
  portal text not null,
  id_portal text not null,
  fonte text not null default 'email',
  link text not null,
  foto text,
  titulo text,
  resumo text,
  preco numeric(12,2),
  tipo_imovel text,
  tipologia text,
  area_m2 numeric(8,2),
  distrito text,
  concelho text,
  freguesia text,
  anunciante text check (anunciante in ('particular', 'profissional')),
  primeiro_visto date not null default current_date,
  ultimo_visto date not null default current_date,
  ativo boolean not null default true,
  preco_anterior numeric(12,2),
  unique (portal, id_portal)
);
create index if not exists imoveis_mercado_zona on imoveis_mercado (distrito, concelho) where ativo;
alter table imoveis_mercado enable row level security;
drop policy if exists "leitura geral" on imoveis_mercado;
drop policy if exists "membros leem" on imoveis_mercado;
create policy "membros leem" on imoveis_mercado for select to authenticated using ((select e_membro()));

create table if not exists mercado_config (
  chave text primary key,
  valor text not null
);
alter table mercado_config enable row level security;

create table if not exists sugestoes_mercado (
  id uuid primary key default gen_random_uuid(),
  comprador_id uuid not null references compradores(id) on delete cascade,
  imovel_id uuid not null references imoveis_mercado(id) on delete cascade,
  nota smallint check (nota between 0 and 10),
  porque text,
  confirmar text,
  estado text not null default 'nova' check (estado in ('nova', 'enviada', 'descartada')),
  created_at timestamptz not null default now(),
  unique (comprador_id, imovel_id)
);
alter table sugestoes_mercado add column if not exists motivo text not null default 'novo';
alter table sugestoes_mercado add column if not exists avisada boolean not null default false;
-- Porque o agente pôs o anúncio de parte (Caro, Zona, Estado...): a IA usa-o nas avaliações seguintes do mesmo comprador.
alter table sugestoes_mercado add column if not exists motivo_descarte text;
alter table sugestoes_mercado drop constraint if exists sugestoes_mercado_motivo_descarte_check;
alter table sugestoes_mercado add constraint sugestoes_mercado_motivo_descarte_check check (motivo_descarte is null or length(motivo_descarte) <= 40);
alter table sugestoes_mercado drop constraint if exists sugestoes_mercado_motivo_check;
alter table sugestoes_mercado add constraint sugestoes_mercado_motivo_check check (motivo in ('novo', 'baixou'));
create index if not exists sugestoes_mercado_comprador on sugestoes_mercado (comprador_id, estado);

-- Isolamento por empresa (igual às tabelas da migracao_multiempresa.sql, onde sugestoes_mercado também está nas listas).
alter table sugestoes_mercado add column if not exists empresa_id uuid references empresas(id) on delete cascade;
update sugestoes_mercado set empresa_id = unica_empresa() where empresa_id is null;
alter table sugestoes_mercado alter column empresa_id set not null;
create index if not exists sugestoes_mercado_empresa on sugestoes_mercado (empresa_id);
create index if not exists sugestoes_mercado_por_avisar on sugestoes_mercado (empresa_id) where not avisada;
drop trigger if exists t_empresa on sugestoes_mercado;
create trigger t_empresa before insert on sugestoes_mercado for each row execute function definir_empresa();
alter table sugestoes_mercado enable row level security;
drop policy if exists "autenticado total" on sugestoes_mercado;
drop policy if exists "da minha empresa" on sugestoes_mercado;
create policy "da minha empresa" on sugestoes_mercado for all to authenticated
  using (empresa_id = (select empresa_atual())) with check (empresa_id = (select empresa_atual()));

-- ---------------------------------------------------------------------------
-- 2. Regras: as do Cockpit (lib/oportunidades.ts, corresponde), em SQL
--    zona do comprador, tipo de imóvel, tipologia mínima e preço até +10% do orçamento.
--    Corre com os direitos de quem chama: numa sessão de agente, a RLS só deixa ver as zonas da sua empresa.
-- ---------------------------------------------------------------------------
create or replace function mercado_serve(c compradores, i imoveis_mercado) returns boolean
language sql stable set search_path = public
as $$
  with ordem as (select array['T0', 'T1', 'T2', 'T3', 'T4', 'T5 ou mais'] as t),
  maximo as (
    select coalesce(
      (select nullif(nullif(o->>'valor', ''), '0')::numeric
         from jsonb_array_elements(case when jsonb_typeof(c.orcamentos) = 'array' then c.orcamentos else '[]'::jsonb end) o
        where o->>'tipologia' = i.tipologia limit 1),
      nullif(c.expectativa_valor, 0)
    ) as v
  )
  select
    exists (
      select 1 from comprador_zonas z
      where z.comprador_id = c.id and z.distrito = i.distrito
        and (nullif(z.concelho, '') is null or z.concelho = i.concelho)
        and (nullif(z.freguesia, '') is null or z.freguesia = i.freguesia)
    )
    and (nullif(c.tipo_imovel, '') is null or i.tipo_imovel is null or c.tipo_imovel = i.tipo_imovel)
    and (
      nullif(c.tipologia_minima, '') is null or i.tipologia is null
      or array_position((select t from ordem), c.tipologia_minima) is null
      or array_position((select t from ordem), i.tipologia) is null
      or array_position((select t from ordem), i.tipologia) >= array_position((select t from ordem), c.tipologia_minima)
    )
    and (i.preco is null or (select v from maximo) is null or i.preco <= (select v from maximo) * 1.1)
$$;

-- Há quantos dias um anúncio conta como "no mercado" desde a última vez que apareceu num email.
create or replace function mercado_dias_ativo() returns integer language sql immutable as $$ select 90 $$;

-- ---------------------------------------------------------------------------
-- 3. Recolha: grava os anúncios lidos de um email e cria as sugestões para todas as empresas
-- ---------------------------------------------------------------------------
create or replace function mercado_registar(p_segredo text, p_portal text, p_anuncios jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  a jsonb;
  v_id uuid;
  v_antes numeric;
  v_sem_zona boolean;
  v_preco numeric;
  v_link text;
  v_foto text;
  v_lidos int := 0;
  v_novos int := 0;
  v_descidas int := 0;
  v_sug int := 0;
  v_n int;
  v_novos_ids uuid[] := '{}';
  v_baixou_ids uuid[] := '{}';
  a_procurar constant text[] := array['lead_qualificada', 'imoveis_enviados', 'visitas_realizadas', 'propostas_efetuadas'];
begin
  if p_segredo is null or length(p_segredo) < 20 or not exists (
    select 1 from mercado_config where chave = 'segredo_sha256' and valor = encode(sha256(convert_to(p_segredo, 'UTF8')), 'hex')
  ) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  if p_portal is null or p_portal !~ '^[a-z0-9-]{2,30}$' then raise exception 'Portal inválido.'; end if;
  if jsonb_typeof(p_anuncios) is distinct from 'array' then raise exception 'Anúncios inválidos.'; end if;
  if jsonb_array_length(p_anuncios) > 300 then raise exception 'Demasiados anúncios de uma vez.'; end if;

  for a in select value from jsonb_array_elements(p_anuncios) loop
    v_link := a->>'link';
    -- só endereços https (o link e a foto aparecem na app: nada de javascript: nem http:)
    if coalesce(a->>'id_portal', '') = '' or v_link is null or v_link !~ '^https://' then continue; end if;
    v_foto := case when a->>'foto' ~ '^https://' then left(a->>'foto', 500) end;
    v_preco := case when (a->>'preco') ~ '^[0-9]+(\.[0-9]+)?$' then (a->>'preco')::numeric end;
    v_lidos := v_lidos + 1;
    v_id := null;
    v_antes := null;
    select id, preco, distrito is null into v_id, v_antes, v_sem_zona from imoveis_mercado where portal = p_portal and id_portal = left(a->>'id_portal', 60);

    if v_id is null then
      insert into imoveis_mercado (portal, id_portal, fonte, link, foto, titulo, resumo, preco, tipo_imovel, tipologia, area_m2,
                                   distrito, concelho, freguesia, anunciante)
      values (
        p_portal, left(a->>'id_portal', 60), case when a->>'fonte' = 'leitura' then 'leitura' else 'email' end, left(v_link, 500), v_foto,
        left(a->>'titulo', 200), left(a->>'resumo', 600), v_preco, left(a->>'tipo_imovel', 40), left(a->>'tipologia', 20),
        case when (a->>'area_m2') ~ '^[0-9]+(\.[0-9]+)?$' and (a->>'area_m2')::numeric < 1000000 then (a->>'area_m2')::numeric end,
        left(a->>'distrito', 80), left(a->>'concelho', 80), left(a->>'freguesia', 200),
        case when a->>'anunciante' in ('particular', 'profissional') then a->>'anunciante' end
      )
      returning id into v_id;
      v_novos := v_novos + 1;
      v_novos_ids := v_novos_ids || v_id;
    else
      if v_preco is not null and v_antes is not null and v_preco < v_antes then
        v_descidas := v_descidas + 1;
        v_baixou_ids := v_baixou_ids || v_id;
      end if;
      update imoveis_mercado set
        ultimo_visto = current_date,
        ativo = true,
        preco = coalesce(v_preco, preco),
        preco_anterior = case when v_preco < v_antes then v_antes else preco_anterior end,
        foto = coalesce(v_foto, foto),
        -- completa o que faltava (por exemplo a zona, quando um email a traz e outro não), sem apagar o que já se sabia
        tipo_imovel = coalesce(tipo_imovel, left(a->>'tipo_imovel', 40)),
        tipologia = coalesce(tipologia, left(a->>'tipologia', 20)),
        distrito = coalesce(distrito, left(a->>'distrito', 80)),
        concelho = coalesce(concelho, left(a->>'concelho', 80)),
        freguesia = coalesce(freguesia, left(a->>'freguesia', 200))
      where id = v_id;
      -- passou a ter zona: cruza com os compradores como se fosse novo
      if v_sem_zona and coalesce(a->>'distrito', '') <> '' then v_novos_ids := v_novos_ids || v_id; end if;
    end if;
  end loop;

  -- Anúncios que não aparecem há muito tempo saem das sugestões.
  update imoveis_mercado set ativo = false where ativo and ultimo_visto < current_date - mercado_dias_ativo();

  -- Sugestões: imóveis novos x compradores a procurar, de todas as empresas ativas.
  insert into sugestoes_mercado (comprador_id, imovel_id, empresa_id, motivo)
  select c.id, i.id, c.empresa_id, 'novo'
  from imoveis_mercado i
  cross join compradores c
  join empresas e on e.id = c.empresa_id and not e.suspensa
  where i.id = any(v_novos_ids) and c.estado = any(a_procurar) and mercado_serve(c, i)
  on conflict (comprador_id, imovel_id) do nothing;
  get diagnostics v_n = row_count;
  v_sug := v_sug + v_n;

  -- Baixou de preço: as sugestões que já existiam voltam a avisar, e entram os compradores a quem agora já serve.
  update sugestoes_mercado set motivo = 'baixou', avisada = false
  where imovel_id = any(v_baixou_ids) and estado <> 'descartada';
  insert into sugestoes_mercado (comprador_id, imovel_id, empresa_id, motivo)
  select c.id, i.id, c.empresa_id, 'baixou'
  from imoveis_mercado i
  cross join compradores c
  join empresas e on e.id = c.empresa_id and not e.suspensa
  where i.id = any(v_baixou_ids) and c.estado = any(a_procurar) and mercado_serve(c, i)
  on conflict (comprador_id, imovel_id) do nothing;
  get diagnostics v_n = row_count;
  v_sug := v_sug + v_n;

  return jsonb_build_object('lidos', v_lidos, 'novos', v_novos, 'descidas', v_descidas, 'sugestoes', v_sug);
end $$;

-- ---------------------------------------------------------------------------
-- 4. Procura para um comprador (ao criar ou editar o comprador, na ficha). Corre com a sessão do agente:
--    a RLS garante que só vê o seu comprador e que a sugestão fica na sua empresa.
-- ---------------------------------------------------------------------------
create or replace function mercado_sugerir(p_comprador uuid)
returns integer
language plpgsql security invoker set search_path = public
as $$
declare v_n int;
begin
  insert into sugestoes_mercado (comprador_id, imovel_id)
  select c.id, i.id
  from compradores c
  join imoveis_mercado i on i.ativo and i.ultimo_visto >= current_date - mercado_dias_ativo()
  where c.id = p_comprador and mercado_serve(c, i)
  order by i.primeiro_visto desc
  limit 60
  on conflict (comprador_id, imovel_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function mercado_registar(text, text, jsonb) from public;
grant execute on function mercado_registar(text, text, jsonb) to anon, authenticated, service_role;
revoke all on function mercado_sugerir(uuid) from public, anon;
grant execute on function mercado_sugerir(uuid) to authenticated, service_role;
revoke all on function mercado_serve(compradores, imoveis_mercado) from public, anon;
grant execute on function mercado_serve(compradores, imoveis_mercado) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4b. Zonas sem alertas: onde há compradores a procurar e não chega nenhum anúncio há p_dias dias. A rotina do Gmail
--     pede esta lista (com o segredo da recolha) e manda um email a dizer que falta guardar uma pesquisa nos portais.
--     Devolve só nomes de zonas e contagens: nada de nomes de compradores nem de empresas.
--     As empresas de demonstração e de ensaio (compradores inventados) não contam.
-- ---------------------------------------------------------------------------
create or replace function mercado_zonas_sem_alertas(p_segredo text, p_dias integer default 14)
returns table (distrito text, concelho text, compradores integer, empresas integer)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if p_segredo is null or length(p_segredo) < 20 or not exists (
    select 1 from mercado_config where chave = 'segredo_sha256' and valor = encode(sha256(convert_to(p_segredo, 'UTF8')), 'hex')
  ) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  return query
  select z.distrito, z.concelho, count(distinct c.id)::integer, count(distinct c.empresa_id)::integer
  from comprador_zonas z
  join compradores c on c.id = z.comprador_id
  join empresas e on e.id = c.empresa_id and not e.suspensa and coalesce(e.codigo, '') not in ('demo', 'ensaio')
  where c.estado = any(array['lead_qualificada', 'imoveis_enviados', 'visitas_realizadas', 'propostas_efetuadas'])
    and z.distrito is not null
    and not exists (
      select 1 from imoveis_mercado i
      where i.distrito = z.distrito and (z.concelho is null or i.concelho = z.concelho)
        and i.ultimo_visto >= current_date - greatest(coalesce(p_dias, 14), 1)
    )
  group by z.distrito, z.concelho
  order by 3 desc, 1, 2;
end $$;
revoke all on function mercado_zonas_sem_alertas(text, integer) from public, authenticated;
grant execute on function mercado_zonas_sem_alertas(text, integer) to anon, service_role;

-- ---------------------------------------------------------------------------
-- 5. Avisos (opcional, depois de publicar a função mercado-avisar, ver LEIAME.md secção "Imóveis do mercado"):
--    de 15 em 15 minutos, uma notificação por empresa com as sugestões novas. Trocar <PROJECT_REF> e <CRON_SECRET>.
-- select cron.schedule(
--   'cockpit-mercado-avisar',
--   '*/15 * * * *',
--   $$ select net.http_post(
--        url := 'https://<PROJECT_REF>.supabase.co/functions/v1/mercado-avisar',
--        headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
--        body := '{}'::jsonb
--      ) $$
-- );
