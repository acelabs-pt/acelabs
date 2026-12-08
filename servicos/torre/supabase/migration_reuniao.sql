-- Próxima reunião dos sócios e os próximos passos até lá. Pode correr-se mais de uma vez.
create table if not exists public.reuniao (
  chave text primary key default 'proxima' check (chave = 'proxima'),   -- só há uma linha: a próxima reunião
  data date,
  hora text,
  atualizado_em timestamptz not null default now()
);
create table if not exists public.proximos_passos (
  id uuid primary key default gen_random_uuid(),
  texto text not null check (length(trim(texto)) > 0),
  feito boolean not null default false,
  responsavel text check (responsavel in ('Miguel', 'Pedro', 'Os dois')),   -- quem trata deste ponto
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
alter table public.proximos_passos add column if not exists responsavel text check (responsavel in ('Miguel', 'Pedro', 'Os dois'));
-- Data limite, urgência, notas e arquivo dos pontos (2026-12-08).
alter table public.proximos_passos add column if not exists prazo date;
alter table public.proximos_passos add column if not exists urgente boolean not null default false;
alter table public.proximos_passos add column if not exists notas text;
alter table public.proximos_passos add column if not exists feito_em timestamptz;
alter table public.proximos_passos add column if not exists arquivado_em timestamptz;
create index if not exists proximos_passos_feito on public.proximos_passos (feito, criado_em);

do $$
declare t text;
begin
  foreach t in array array['reuniao', 'proximos_passos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists socios_tudo on public.%I', t);
    execute format('create policy socios_tudo on public.%I for all to authenticated using (public.e_socio()) with check (public.e_socio())', t);
    execute format('drop trigger if exists auditoria on public.%I', t);
    execute format('create trigger auditoria after insert or update or delete on public.%I for each row execute function public.registar_auditoria()', t);
  end loop;
end $$;
