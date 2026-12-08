-- Funil dos proprietários sem a etapa "Envio de dossiê digital" (2026-12-08): o envio do dossiê passa a ser só uma tarefa.
--   Lead > Reunião agendada > Reunião realizada > Em processo de follow-up > Angariado (+ Perdido).
-- Quem estava em "Envio de dossiê digital" volta a "Reunião realizada" (a etapa anterior; a tarefa do dossiê mantém-se como está).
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

update public.proprietarios set estado = 'reuniao_angariacao' where estado = 'dossier_enviado';

alter table public.proprietarios
  add constraint proprietarios_estado_check
  check (estado in ('lead', 'reuniao_marcada', 'reuniao_angariacao', 'follow_up', 'angariado', 'perdido'));
