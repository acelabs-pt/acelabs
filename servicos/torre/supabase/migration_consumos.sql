-- Consumos da API da Anthropic: saldos lidos na consola, carregamentos e mínimo para avisar. Pode correr-se mais de uma vez.
create table if not exists public.api_creditos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('saldo', 'carregamento', 'minimo')),
  valor bigint not null check (valor >= 0),        -- cêntimos de dólar
  quando timestamptz not null default now(),
  nota text
);

alter table public.api_creditos enable row level security;
drop policy if exists socios_tudo on public.api_creditos;
create policy socios_tudo on public.api_creditos for all to authenticated using (public.e_socio()) with check (public.e_socio());
drop trigger if exists auditoria on public.api_creditos;
create trigger auditoria after insert or update or delete on public.api_creditos for each row execute function public.registar_auditoria();
