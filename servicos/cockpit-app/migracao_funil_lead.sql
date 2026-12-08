-- Funil dos proprietários com "Lead" à cabeça (2026-12-08):
--   Lead > Reunião agendada > Reunião realizada > Envio de dossiê digital > Em processo de follow-up > Angariado (+ Perdido).
-- Os ids reuniao_marcada e reuniao_angariacao mantêm-se (só os nomes mudaram na app). Todo o proprietário novo entra como 'lead'
-- e passa a 'reuniao_marcada' quando o consultor marca a reunião de angariação.
-- Correr no projeto partilhado do Cockpit ("Cockpit - partilhado", gebqaxhwebsmoeqpzzzg) ANTES de publicar o código.
-- Pode correr-se duas vezes sem erro.

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.proprietarios'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%estado%'
  loop
    execute format('alter table public.proprietarios drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.proprietarios
  add constraint proprietarios_estado_check
  check (estado in ('lead', 'reuniao_marcada', 'reuniao_angariacao', 'dossier_enviado', 'follow_up', 'angariado', 'perdido'));
alter table public.proprietarios alter column estado set default 'lead';

-- Quem está em "Marcação de reunião" sem reunião marcada passa a Lead (com reunião marcada fica em "Reunião agendada").
update public.proprietarios set estado = 'lead' where estado = 'reuniao_marcada' and reuniao_em is null;
