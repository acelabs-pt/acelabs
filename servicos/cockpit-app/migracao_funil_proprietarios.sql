-- Funil dos proprietários simplificado (2026-12-01):
--   Marcação de reunião > Reunião de angariação > Envio de dossiê digital > Em processo de follow-up > Angariado (+ Perdido).
-- Correr no projeto partilhado do Cockpit ("Cockpit - partilhado", gebqaxhwebsmoeqpzzzg) ANTES de publicar o código.
-- Pode correr-se duas vezes sem erro. Antes: fsbo e reuniao_marcada passam a reuniao_marcada;
-- imovel_vendido_enviado, follow_up_1 e follow_up_2 passam a follow_up.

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

update public.proprietarios set estado = 'reuniao_marcada' where estado = 'fsbo';
update public.proprietarios set estado = 'follow_up' where estado in ('imovel_vendido_enviado', 'follow_up_1', 'follow_up_2');

alter table public.proprietarios
  add constraint proprietarios_estado_check
  check (estado in ('reuniao_marcada', 'reuniao_angariacao', 'dossier_enviado', 'follow_up', 'angariado', 'perdido'));
alter table public.proprietarios alter column estado set default 'reuniao_marcada';
