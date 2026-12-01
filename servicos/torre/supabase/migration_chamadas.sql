-- Registo de chamadas a consultores (consultor, marca, contacto, se atendeu e observações). Pode correr-se mais de uma vez.
create table if not exists public.chamadas (
  id uuid primary key default gen_random_uuid(),
  consultor text not null,                  -- com quem se falou (ou tentou falar)
  marca text,                               -- Remax, Century 21, ERA...
  contacto text,                            -- telemóvel ou email
  atendeu boolean,                          -- true atendeu, false não atendeu, vazio por ligar
  observacoes text,
  data date not null default (now() at time zone 'Europe/Lisbon')::date,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists chamadas_data on public.chamadas (data);
-- Se a tabela já existia com "atendeu" obrigatório: passa a poder ficar por escolher.
alter table public.chamadas alter column atendeu drop not null;
alter table public.chamadas alter column atendeu drop default;

alter table public.chamadas enable row level security;
drop policy if exists socios_tudo on public.chamadas;
create policy socios_tudo on public.chamadas for all to authenticated using (public.e_socio()) with check (public.e_socio());
drop trigger if exists auditoria on public.chamadas;
create trigger auditoria after insert or update or delete on public.chamadas for each row execute function public.registar_auditoria();
