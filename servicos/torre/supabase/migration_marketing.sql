-- Custos de marketing: o que se gastou, em que ação e quando. Pode correr-se mais de uma vez.
create table if not exists public.marketing_custos (
  id uuid primary key default gen_random_uuid(),
  acao text not null,                       -- que ação de marketing foi
  data date not null default current_date,
  valor_centimos bigint not null check (valor_centimos >= 0),
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists marketing_custos_data on public.marketing_custos (data);

alter table public.marketing_custos enable row level security;
drop policy if exists socios_tudo on public.marketing_custos;
create policy socios_tudo on public.marketing_custos for all to authenticated using (public.e_socio()) with check (public.e_socio());
drop trigger if exists auditoria on public.marketing_custos;
create trigger auditoria after insert or update or delete on public.marketing_custos for each row execute function public.registar_auditoria();
