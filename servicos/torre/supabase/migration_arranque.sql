-- Arranque de cada cliente (passo a passo: minuta, tabelas de compradores, proprietários e angariações, metas). Pode correr-se mais de uma vez.
create table if not exists public.arranque_clientes (
  entidade_id uuid primary key references public.entidades (id) on delete cascade,
  minuta boolean not null default false,          -- 1. minuta do contrato tratada
  compradores boolean not null default false,     -- 2. tabela de compradores recebida e importada
  proprietarios boolean not null default false,   -- 3. tabela de proprietários
  angariacoes boolean not null default false,     -- 4. tabela de angariações
  meta_angariacoes int check (meta_angariacoes is null or meta_angariacoes >= 0),                 -- 5. metas: angariações (no ano)
  reunioes_por_angariacao numeric(6, 1) check (reunioes_por_angariacao is null or reunioes_por_angariacao >= 0),
  valor_medio_venda bigint check (valor_medio_venda is null or valor_medio_venda >= 0),            -- cêntimos
  visitas_por_transacao numeric(6, 1) check (visitas_por_transacao is null or visitas_por_transacao >= 0),
  inicio_uso date,                                -- mês em que começa a usar a aplicação (dia 1)
  meta_faturacao bigint check (meta_faturacao is null or meta_faturacao >= 0),   -- o que quer faturar até ao fim do ano (cêntimos)
  atualizado_em timestamptz not null default now()
);
-- Se a tabela já existia sem estas colunas:
alter table public.arranque_clientes add column if not exists inicio_uso date;
alter table public.arranque_clientes add column if not exists meta_faturacao bigint check (meta_faturacao is null or meta_faturacao >= 0);

alter table public.arranque_clientes enable row level security;
drop policy if exists socios_tudo on public.arranque_clientes;
create policy socios_tudo on public.arranque_clientes for all to authenticated using (public.e_socio()) with check (public.e_socio());
drop trigger if exists auditoria on public.arranque_clientes;
create trigger auditoria after insert or update or delete on public.arranque_clientes for each row execute function public.registar_auditoria();
