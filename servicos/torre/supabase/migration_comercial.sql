-- Comercial (2026-11-21): funil de leads, investimento por canal e o plano comercial (pressupostos do simulador, texto do
-- plano e mensagens prontas). Pode correr-se mais de uma vez. Também está no schema.sql (npm run schema aplica tudo).
--
-- O repositório é público: os preços, custos e o texto do plano NUNCA vão para o código. Vivem só na tabela
-- plano_comercial e carregam-se a partir de business-center/plano-comercial/plano.json (fora do git) com `npm run plano`.

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  empresa text,                     -- agência ou empresa
  cargo text,
  email text,
  telemovel text,
  localidade text,
  segmento text not null default 'consultor' check (segmento in ('consultor', 'team_leader', 'agencia', 'investidor', 'outro')),
  produto text not null default 'cockpit' check (produto in ('diagnostico', 'painel', 'automacao', 'formacao', 'cpcv', 'cockpit', 'medida')),
  canal text not null default 'outbound' check (canal in ('linkedin', 'instagram', 'facebook', 'meta_ads', 'linkedin_ads', 'google_ads', 'indicacao', 'parceiro', 'outbound', 'telefone', 'presencial', 'evento', 'site', 'tester', 'outro')),
  estado text not null default 'novo' check (estado in ('novo', 'contactado', 'conversa', 'proposta', 'ganho', 'perdido')),
  utilizadores int not null default 1 check (utilizadores >= 1),   -- consultores, no Cockpit
  valor_setup bigint not null default 0 check (valor_setup >= 0),
  valor_mensal bigint not null default 0 check (valor_mensal >= 0),
  proximo_passo text,
  proximo_em date,
  motivo_perda text,
  dono uuid references public.socios (id) on delete set null,
  entidade_id uuid references public.entidades (id) on delete set null,   -- preenchido quando passa a cliente
  tester_id uuid unique references public.testers (id) on delete set null,
  notas text,
  -- Quando chegou a cada etapa (para medir o funil por canal, mesmo que depois se perca).
  contactado_em date,
  conversa_em date,
  proposta_em date,
  fechado_em date,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists leads_estado on public.leads (estado);
create index if not exists leads_proximo on public.leads (proximo_em);

-- Dinheiro posto em cada canal, por mês (publicidade, Sales Navigator, eventos, ofertas de indicação...). O gasto real
-- continua nos movimentos (categorias "Publicidade" e "Prospeção"); aqui diz-se a que canal pertence.
create table if not exists public.investimentos (
  id uuid primary key default gen_random_uuid(),
  mes date not null check (extract(day from mes) = 1),
  canal text not null check (canal in ('linkedin', 'instagram', 'facebook', 'meta_ads', 'linkedin_ads', 'google_ads', 'indicacao', 'parceiro', 'outbound', 'telefone', 'presencial', 'evento', 'site', 'tester', 'outro')),
  valor bigint not null check (valor > 0),
  notas text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists investimentos_mes on public.investimentos (mes desc);

-- Uma só linha: os pressupostos do simulador (preços, custos fixos, investimento, metas), o texto do plano (markdown) e as
-- mensagens prontas a copiar.
create table if not exists public.plano_comercial (
  id smallint primary key default 1 check (id = 1),
  pressupostos jsonb not null default '{}'::jsonb,
  texto text not null default '',
  atualizado_em timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['leads', 'investimentos', 'plano_comercial'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists socios_tudo on public.%I', t);
    execute format('create policy socios_tudo on public.%I for all to authenticated using (public.e_socio()) with check (public.e_socio())', t);
    execute format('drop trigger if exists auditoria on public.%I', t);
  end loop;
end $$;
-- O plano tem id smallint (o registo de ações guarda uuid): fica de fora do gatilho e o resto entra.
create trigger auditoria after insert or update or delete on public.leads for each row execute function public.registar_auditoria();
create trigger auditoria after insert or update or delete on public.investimentos for each row execute function public.registar_auditoria();
