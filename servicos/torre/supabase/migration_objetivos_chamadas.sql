-- Objetivos mensais completos: cria a tabela se ainda não existir (com a regra de acesso e a auditoria) e põe os valores
-- iniciais 15 chamadas, 4 reuniões e 2 clientes fechados. Só um ficheiro a correr; pode correr-se mais de uma vez.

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

-- Objetivo "chamadas por mês" nos objetivos mensais, e valores iniciais: 15 chamadas, 4 reuniões, 2 clientes fechados.
alter table public.objetivos drop constraint if exists objetivos_chave_check;
alter table public.objetivos add constraint objetivos_chave_check check (chave in ('criativos_meta', 'chamadas', 'reunioes', 'clientes_fechados'));

insert into public.objetivos (chave, valor) values ('chamadas', 15), ('reunioes', 4), ('clientes_fechados', 2)
on conflict (chave) do update set valor = excluded.valor, atualizado_em = now() where public.objetivos.valor = 0;
