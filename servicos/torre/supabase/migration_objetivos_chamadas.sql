-- Objetivo "chamadas por mês" nos objetivos mensais, e valores iniciais: 15 chamadas, 4 reuniões, 2 clientes fechados.
-- Pode correr-se mais de uma vez: só põe o valor inicial onde o objetivo ainda está a 0 (não mexe no que já foi definido).
alter table public.objetivos drop constraint if exists objetivos_chave_check;
alter table public.objetivos add constraint objetivos_chave_check check (chave in ('criativos_meta', 'chamadas', 'reunioes', 'clientes_fechados'));

insert into public.objetivos (chave, valor) values ('chamadas', 15), ('reunioes', 4), ('clientes_fechados', 2)
on conflict (chave) do update set valor = excluded.valor, atualizado_em = now() where public.objetivos.valor = 0;
