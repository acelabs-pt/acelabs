-- Vendas particulares e saúde da recolha dos Imóveis do mercado (plano de 2026-12-09).
-- Corre no Supabase partilhado do Cockpit, DEPOIS de migration_imoveis_mercado.sql. Pode correr mais de uma vez.
--
-- 1. particulares_decisoes: o que cada empresa fez a um anúncio de particular (adicionou aos proprietários ou ignorou).
-- 2. mercado_portais: quando chegou o último anúncio de cada portal, para avisar quando um portal deixa de mandar alertas.
-- 3. mercado_marcar_particulares: marca como particulares os anúncios de uma pesquisa "Particulares ..." nos portais.

-- ---------------------------------------------------------------------------
-- 1. Decisões por empresa (isolamento igual às tabelas da migracao_multiempresa.sql, onde esta tabela também está nas listas)
-- ---------------------------------------------------------------------------
create table if not exists particulares_decisoes (
  id uuid primary key default gen_random_uuid(),
  imovel_id uuid not null references imoveis_mercado(id) on delete cascade,
  decisao text not null check (decisao in ('adicionado', 'ignorado')),
  proprietario_id uuid references proprietarios(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists particulares_decisoes_imovel on particulares_decisoes (imovel_id);
alter table particulares_decisoes add column if not exists empresa_id uuid references empresas(id) on delete cascade;
update particulares_decisoes set empresa_id = unica_empresa() where empresa_id is null;
alter table particulares_decisoes alter column empresa_id set not null;
-- Cada empresa decide uma vez por anúncio (outra empresa pode decidir o contrário).
create unique index if not exists particulares_decisoes_unica on particulares_decisoes (empresa_id, imovel_id);
drop trigger if exists t_empresa on particulares_decisoes;
create trigger t_empresa before insert on particulares_decisoes for each row execute function definir_empresa();
alter table particulares_decisoes enable row level security;
drop policy if exists "autenticado total" on particulares_decisoes;
drop policy if exists "da minha empresa" on particulares_decisoes;
create policy "da minha empresa" on particulares_decisoes for all to authenticated
  using (empresa_id = (select empresa_atual())) with check (empresa_id = (select empresa_atual()));

-- ---------------------------------------------------------------------------
-- 2. Último anúncio por portal. Atualizado por um gatilho sempre que a recolha grava um anúncio (novo ou visto outra vez).
--    A desativação dos antigos (update só de "ativo") não conta: o gatilho só olha para ultimo_visto.
-- ---------------------------------------------------------------------------
create table if not exists mercado_portais (
  portal text primary key,
  ultimo_em timestamptz not null default now()
);
alter table mercado_portais enable row level security; -- sem regras: só as funções abaixo e a service_role

create or replace function mercado_portal_visto() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into mercado_portais (portal, ultimo_em) values (new.portal, now())
  on conflict (portal) do update set ultimo_em = excluded.ultimo_em;
  return null;
end $$;
revoke all on function mercado_portal_visto() from public, anon, authenticated;

drop trigger if exists t_portal_visto on imoveis_mercado;
create trigger t_portal_visto after insert or update of ultimo_visto on imoveis_mercado
  for each row execute function mercado_portal_visto();

-- Ponto de partida com o que já está na base (fim do dia do último anúncio visto).
insert into mercado_portais (portal, ultimo_em)
select portal, (max(ultimo_visto) + 1)::timestamptz - interval '1 second' from imoveis_mercado group by portal
on conflict (portal) do nothing;

-- Portais que mandavam alertas (nos últimos 14 dias) e estão calados há mais de p_horas horas.
-- Pedida pela rota /api/mercado/zonas com o segredo da recolha; só nomes de portais e datas.
create or replace function mercado_portais_parados(p_segredo text, p_horas integer default 36)
returns table (portal text, ultimo_em timestamptz)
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
  select p.portal, p.ultimo_em from mercado_portais p
  where p.ultimo_em < now() - make_interval(hours => greatest(coalesce(p_horas, 36), 1))
    and p.ultimo_em >= now() - interval '14 days'
  order by p.ultimo_em;
end $$;
revoke all on function mercado_portais_parados(text, integer) from public, authenticated;
grant execute on function mercado_portais_parados(text, integer) to anon, service_role;

-- ---------------------------------------------------------------------------
-- 3. Pesquisas "Particulares ...": a rota de recolha chama isto depois de gravar os anúncios de um email cujo assunto
--    fala em particulares. Marca também os que já estavam na base sem marca (o registo não muda o anunciante).
-- ---------------------------------------------------------------------------
create or replace function mercado_marcar_particulares(p_segredo text, p_portal text, p_ids text[])
returns integer
language plpgsql security definer set search_path = public
as $$
declare v_n integer;
begin
  if p_segredo is null or length(p_segredo) < 20 or not exists (
    select 1 from mercado_config where chave = 'segredo_sha256' and valor = encode(sha256(convert_to(p_segredo, 'UTF8')), 'hex')
  ) then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  update imoveis_mercado set anunciante = 'particular'
  where portal = p_portal and id_portal = any(coalesce(p_ids, '{}')) and anunciante is distinct from 'particular';
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function mercado_marcar_particulares(text, text, text[]) from public, authenticated;
grant execute on function mercado_marcar_particulares(text, text, text[]) to anon, service_role;

-- ---------------------------------------------------------------------------
-- 4. (Opcional, só com confirmação do Pedro) O lote do Imovirtual de 2026-12-08 entrou de uma vez e não volta a ser
--    atualizado. Para deixar de o sugerir a compradores, descomentar e correr UMA vez:
-- update imoveis_mercado set ativo = false
-- where portal = 'imovirtual' and primeiro_visto = '2026-12-08' and ultimo_visto = '2026-12-08';
-- ---------------------------------------------------------------------------
