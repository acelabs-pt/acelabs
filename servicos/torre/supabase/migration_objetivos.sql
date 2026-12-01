-- Objetivos mensais (criativos de Meta Ads a rodar, chamadas, reuniões e clientes fechados por mês). Pode correr-se mais de uma vez.
create table if not exists public.objetivos (
  chave text primary key check (chave in ('criativos_meta', 'chamadas', 'reunioes', 'clientes_fechados')),
  valor int not null default 0 check (valor >= 0),
  atualizado_em timestamptz not null default now()
);

alter table public.objetivos enable row level security;
drop policy if exists socios_tudo on public.objetivos;
create policy socios_tudo on public.objetivos for all to authenticated using (public.e_socio()) with check (public.e_socio());
drop trigger if exists auditoria on public.objetivos;
create trigger auditoria after insert or update or delete on public.objetivos for each row execute function public.registar_auditoria();
