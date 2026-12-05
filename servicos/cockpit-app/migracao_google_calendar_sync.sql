-- Cockpit: ligação ao Google Calendar. As visitas passam sozinhas para um calendário "Visitas Cockpit" na conta Google do
-- consultor (só neste sentido: Cockpit -> Google). Correr depois de migracao_multiempresa.sql. Pode correr-se outra vez.
--
-- As duas tabelas novas NÃO entram nas listas da multiempresa de propósito: a regra "da minha empresa" deixaria um colega
-- ler a chave do Google de outro. Não têm nenhuma regra de acesso: só a função google-calendar (service role) lhes toca.

-- Quem criou a tarefa: diz de quem é a visita numa empresa com várias pessoas. Fica vazio nas tarefas antigas.
alter table tarefas add column if not exists criado_por uuid;
alter table tarefas alter column criado_por set default auth.uid();

-- Tarefa que não é visita mas que o consultor juntou com "Adicionar ao Google Calendar".
alter table tarefas add column if not exists google_incluir boolean not null default false;

create table if not exists google_ligacoes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  calendario_id text not null,
  estado text not null default 'ativa' check (estado in ('ativa', 'caiu')),
  criada_em timestamptz not null default now(),
  sincronizada_em timestamptz
);

-- O que o consultor escolheu passar (Conta, cartão Google Calendar).
alter table google_ligacoes add column if not exists opcoes jsonb not null default '{}'::jsonb;

-- O que já está no Google. tarefa_id sem chave estrangeira: é assim que se sabe que uma tarefa foi apagada.
create table if not exists google_eventos (
  user_id uuid not null references google_ligacoes(user_id) on delete cascade,
  tarefa_id uuid not null,
  assinatura text not null,
  primary key (user_id, tarefa_id)
);

alter table google_ligacoes enable row level security;
alter table google_eventos enable row level security;
revoke all on google_ligacoes, google_eventos from anon, authenticated;

-- A única coisa que a app pode saber: se a MINHA ligação está ativa, caiu, ou não existe (null).
create or replace function google_estado() returns text
language sql stable security definer set search_path = public
as $$ select estado from google_ligacoes where user_id = auth.uid() $$;
revoke all on function google_estado() from public, anon;
grant execute on function google_estado() to authenticated;

-- Ler e guardar as MINHAS opções (null: não tenho ligação).
create or replace function google_opcoes() returns jsonb
language sql stable security definer set search_path = public
as $$ select opcoes from google_ligacoes where user_id = auth.uid() and estado = 'ativa' $$;
create or replace function google_guardar_opcoes(p jsonb) returns void
language sql security definer set search_path = public
as $$ update google_ligacoes set opcoes = p where user_id = auth.uid() and jsonb_typeof(p) = 'object' $$;
revoke all on function google_opcoes(), google_guardar_opcoes(jsonb) from public, anon;
grant execute on function google_opcoes(), google_guardar_opcoes(jsonb) to authenticated;

-- Acerto de minuto a minuto (depois de publicar a função). Trocar <CRON_SECRET> (o mesmo dos lembretes) e correr uma vez.
-- Precisa das extensões pg_cron e pg_net.
-- select cron.schedule('google-calendar', '* * * * *',
--   $$ select net.http_post(
--        url := 'https://gebqaxhwebsmoeqpzzzg.supabase.co/functions/v1/google-calendar',
--        headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
--        body := '{}'::jsonb) $$);
