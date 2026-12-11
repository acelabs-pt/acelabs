-- Cockpit (app nova) - schema de uma instalação.
-- Modelo: venda única, uma cópia isolada por consultor (um projeto Supabase por cliente).
-- Por isso não há organizacao_id: tudo o que existe nesta base pertence ao mesmo consultor.
-- RLS ligada em todas as tabelas, acesso só a utilizadores autenticados.
-- Correr no SQL Editor do Supabase do cliente.

create extension if not exists "pgcrypto";

-- Atualiza updated_at automaticamente
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ---------------------------------------------------------------------------
-- Contactos (pessoa base, partilhada por compradores e proprietários)
-- ---------------------------------------------------------------------------
create table contactos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telemovel text,            -- com indicativo, ex: +351912345678
  email text,
  canal_origem text,         -- Idealista, Meta, Site imobiliária, Placa, ...
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- CRM - Compradores
-- ---------------------------------------------------------------------------
create table compradores (
  id uuid primary key default gen_random_uuid(),
  contacto_id uuid not null references contactos(id) on delete cascade,

  -- qualificação (campos do desenho)
  motivacao smallint check (motivacao between 0 and 10),
  referencia_imovel text,
  tipo_negocio text,         -- Habitação ou Comercial
  tipo_imovel text,          -- Apartamento, Moradia, Terreno, Armazém, Loja, Prédio, ...
  distrito text,
  concelho text,
  freguesia text,
  tipologia_minima text,
  expectativa_valor numeric(12,2),
  orcamentos jsonb not null default '[]'::jsonb,  -- orçamento por tipologia: [{ "tipologia": "T2", "valor": 250000 }]
  financiamento text,
  simulacao_credito text,
  precisa_vender boolean,

  -- funil
  estado text not null default 'lead_qualificada' check (estado in (
    'lead_qualificada', 'imoveis_enviados', 'visitas_realizadas',
    'propostas_efetuadas', 'cpcv', 'escritura', 'negocio_concluido', 'perdido'
  )),
  estado_desde timestamptz not null default now(),   -- base dos alertas "X dias sem avançar"

  -- CPCV e escritura
  cpcv_fechado boolean not null default false,
  cpcv_data date,
  escritura_agendada boolean not null default false,
  escritura_data date,
  escritura_prazo date,      -- fim do prazo, para o countdown de dias

  -- negócio e comissão
  valor_negocio numeric(12,2),
  comissao_valor numeric(12,2),
  comissao_recebida boolean not null default false,   -- só então a transação conta como feita
  comissao_recebida_em date,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on compradores (estado);

-- Imóveis ligados a um comprador (enviado -> visitado -> proposta)
create table comprador_imoveis (
  id uuid primary key default gen_random_uuid(),
  comprador_id uuid not null references compradores(id) on delete cascade,
  link text,
  descricao text,
  enviado_em date,
  visitado_em date,
  proposta_em date,
  created_at timestamptz not null default now()
);
create index on comprador_imoveis (comprador_id);

-- Checklist de documentos em falta para a escritura
create table comprador_documentos (
  id uuid primary key default gen_random_uuid(),
  comprador_id uuid not null references compradores(id) on delete cascade,
  nome text not null,
  entregue boolean not null default false,
  valor numeric(12,2),       -- só para o cheque bancário (ver migration_documento_valor.sql)
  created_at timestamptz not null default now()
);
create index on comprador_documentos (comprador_id);

-- ---------------------------------------------------------------------------
-- CRM - Proprietários
-- ---------------------------------------------------------------------------
create table proprietarios (
  id uuid primary key default gen_random_uuid(),
  contacto_id uuid not null references contactos(id) on delete cascade,

  link_imovel text,
  tipo_negocio text,         -- Habitação ou Comercial
  tipo_imovel text,
  distrito text,
  concelho text,
  freguesia text,
  tipologia text,
  valor numeric(12,2),

  estado text not null default 'lead' check (estado in (
    'lead', 'reuniao_marcada', 'reuniao_angariacao', 'follow_up', 'angariado', 'perdido'
  )),
  estado_desde timestamptz not null default now(),
  reuniao_em timestamptz,    -- base de todos os follow-ups automáticos (2h, 2d, 7d, 14d, 22d, 30d)

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on proprietarios (estado);

-- Documentos que o proprietário tem de entregar (angariação e escritura)
create table proprietario_documentos (
  id uuid primary key default gen_random_uuid(),
  proprietario_id uuid not null references proprietarios(id) on delete cascade,
  nome text not null,
  entregue boolean not null default false,
  created_at timestamptz not null default now()
);
create index on proprietario_documentos (proprietario_id);

-- Registo de chamadas (qualquer contacto)
create table chamadas (
  id uuid primary key default gen_random_uuid(),
  contacto_id uuid not null references contactos(id) on delete cascade,
  ocorreu_em timestamptz not null default now(),
  observacoes text
);
create index on chamadas (contacto_id, ocorreu_em desc);

-- ---------------------------------------------------------------------------
-- Gestor de Angariações
-- ---------------------------------------------------------------------------
create table angariacoes (
  id uuid primary key default gen_random_uuid(),
  proprietario_id uuid references proprietarios(id) on delete set null,
  titulo text not null,      -- tipologia, concelho e freguesia
  referencia text,           -- ID do imóvel
  duracao_dias smallint not null default 180 check (duracao_dias in (120, 180)),
  regime text check (regime in ('exclusivo', 'nao_exclusivo')),   -- contrato em exclusivo ou não
  inicio date not null default current_date,
  vendido_em date,           -- "Vendido" pode ser marcado em qualquer ponto do cronograma
  valor_negocio numeric(12,2),
  comissao_valor numeric(12,2),
  comissao_recebida boolean not null default false,   -- só então a transação conta como feita
  comissao_recebida_em date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ações do plano. dia = dia do contrato em que a ação deve acontecer (0..duracao).
create table angariacao_acoes (
  id uuid primary key default gen_random_uuid(),
  angariacao_id uuid not null references angariacoes(id) on delete cascade,
  nome text not null,        -- Fotografias/Vídeo, Placa de Venda, Open House, ...
  dia smallint not null check (dia >= 0),
  follow_up boolean not null default false,   -- bandeira vermelha
  feita boolean not null default false,
  feita_em timestamptz,
  feedback text,
  created_at timestamptz not null default now()
);
create index on angariacao_acoes (angariacao_id, dia);

-- Imóveis do comprador que são uma angariação minha, e observações da visita (a data é visitado_em).
-- Fica aqui porque a tabela angariacoes só existe a partir deste ponto.
alter table comprador_imoveis add column angariacao_id uuid references angariacoes(id) on delete set null;
alter table comprador_imoveis add column visita_obs text;
alter table comprador_imoveis add column visita_hora text; -- HH:MM, ver migration_visita_hora.sql
alter table comprador_imoveis add column sem_interesse_em date;   -- o comprador disse que não tem interesse
alter table comprador_imoveis add column proposta_obs text;       -- observações da proposta (a data é proposta_em)
create index on comprador_imoveis (angariacao_id);

-- Visitas de clientes de outro consultor a uma angariação minha (só o nome do consultor)
create table visitas_externas (
  id uuid primary key default gen_random_uuid(),
  angariacao_id uuid not null references angariacoes(id) on delete cascade,
  consultor text not null,
  data date not null default current_date,
  obs text,
  created_at timestamptz not null default now()
);
create index on visitas_externas (angariacao_id);

-- Propostas de clientes de outro consultor a uma angariação minha (só o nome do consultor)
create table propostas_externas (
  id uuid primary key default gen_random_uuid(),
  angariacao_id uuid not null references angariacoes(id) on delete cascade,
  consultor text not null,
  data date not null default current_date,
  obs text,
  created_at timestamptz not null default now()
);
create index on propostas_externas (angariacao_id);

-- ---------------------------------------------------------------------------
-- Tarefas e calendário (tudo o que as automações geram acaba aqui)
-- ---------------------------------------------------------------------------
create table tarefas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo text not null default 'tarefa' check (tipo in ('tarefa', 'evento')),
  inicio timestamptz,        -- prazo da tarefa ou início do evento
  fim timestamptz,
  feita boolean not null default false,
  feita_em timestamptz,
  no_calendario boolean not null default true,   -- o agente pode escolher não pôr no calendário
  -- de onde veio
  origem text not null default 'manual' check (origem in (
    'manual', 'meta', 'comprador', 'proprietario', 'angariacao'
  )),
  contacto_id uuid references contactos(id) on delete cascade,
  comprador_id uuid references compradores(id) on delete cascade,
  proprietario_id uuid references proprietarios(id) on delete cascade,
  angariacao_acao_id uuid references angariacao_acoes(id) on delete cascade,
  chave_automacao text,      -- evita duplicar a mesma tarefa automática
  google_event_id text,      -- para a sincronização com Google Calendar (fase posterior)
  google_calendar_em timestamptz,   -- quando o agente levou esta tarefa para o seu Google Calendar (caixa "Google Calendar")
  nao_feita_em timestamptz,  -- dada como "não feita" (já não faz sentido): fica fechada (feita = true) com esta data; ver migration_tarefa_nao_feita.sql
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index on tarefas (chave_automacao) where chave_automacao is not null;
create index on tarefas (inicio) where feita = false;

-- ---------------------------------------------------------------------------
-- Métricas: metas e taxas de conversão
-- ---------------------------------------------------------------------------
create table metas (
  id uuid primary key default gen_random_uuid(),
  ano smallint not null,
  metrica text not null check (metrica in (
    'visitas', 'reunioes_angariacao', 'angariacoes', 'transacoes'
  )),
  valor_anual integer not null default 0,
  -- rácio de conversão (não é percentagem): na linha "visitas" = visitas por transação,
  -- na linha "reunioes_angariacao" = reuniões por angariação
  taxa_conversao numeric(6,2),
  unique (ano, metrica)
);

-- Semanas de trabalho por ano (a meta semanal = meta anual / semanas úteis)
create table metas_config (
  ano smallint primary key,
  semanas_uteis smallint not null default 52 check (semanas_uteis between 1 and 52),
  faturacao_anual numeric(12,2)   -- objetivo máximo do ano: faturação em euros
);

-- Decisão semanal "pôr as metas desta semana no calendário?" (semana = 2026-W42)
create table metas_semanas (
  semana text primary key,
  decisao text not null check (decisao in ('colocada', 'ignorada'))
);

-- Reportes do beta ("Reportar um problema"): texto, captura do ecrã e áudio. Os ficheiros ficam no Storage, bucket privado
-- "feedback" (migration_feedback.sql); aqui só os caminhos. Os sócios leem com a chave de administrador.
create table feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  tipo text not null default 'erro' check (tipo in ('erro', 'sugestao')),
  texto text,
  pagina text,
  captura_path text,
  audio_path text,
  aparelho jsonb,
  versao text,
  estado text not null default 'novo' check (estado in ('novo', 'visto', 'resolvido')),
  check (coalesce(texto, '') <> '' or captura_path is not null or audio_path is not null)
);
create index on feedback (criado_em desc);

-- Imóveis do mercado (anúncios dos portais, lidos dos emails de alerta): base partilhada por todas as empresas.
-- Só a função mercado_registar escreve (migration_imoveis_mercado.sql, que também cria as funções e as regras finais).
create table imoveis_mercado (
  id uuid primary key default gen_random_uuid(),
  portal text not null,
  id_portal text not null,
  fonte text not null default 'email',
  link text not null,
  foto text,
  titulo text,
  resumo text,
  preco numeric(12,2),
  tipo_imovel text,
  tipologia text,
  area_m2 numeric(8,2),
  distrito text,
  concelho text,
  freguesia text,
  anunciante text check (anunciante in ('particular', 'profissional')),
  primeiro_visto date not null default current_date,
  ultimo_visto date not null default current_date,
  ativo boolean not null default true,
  preco_anterior numeric(12,2),
  unique (portal, id_portal)
);

-- Imóveis do mercado sugeridos a cada comprador (de cada empresa).
create table sugestoes_mercado (
  id uuid primary key default gen_random_uuid(),
  comprador_id uuid not null references compradores(id) on delete cascade,
  imovel_id uuid not null references imoveis_mercado(id) on delete cascade,
  nota smallint check (nota between 0 and 10),
  porque text,
  confirmar text,
  estado text not null default 'nova' check (estado in ('nova', 'enviada', 'descartada')),
  motivo text not null default 'novo' check (motivo in ('novo', 'baixou')),
  avisada boolean not null default false,
  created_at timestamptz not null default now(),
  unique (comprador_id, imovel_id)
);
create index on sugestoes_mercado (comprador_id, estado);

-- Vendas particulares: o que cada empresa fez a um anúncio de particular (adicionou aos proprietários ou ignorou).
-- O anúncio é da base partilhada; a decisão é da empresa. Ver migration_particulares.sql.
create table particulares_decisoes (
  id uuid primary key default gen_random_uuid(),
  imovel_id uuid not null references imoveis_mercado(id) on delete cascade,
  decisao text not null check (decisao in ('adicionado', 'ignorado')),
  proprietario_id uuid references proprietarios(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on particulares_decisoes (imovel_id);

-- Último anúncio recebido de cada portal (saúde da recolha). Sem empresa: só a recolha e a service_role lhe tocam.
create table mercado_portais (
  portal text primary key,
  ultimo_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Triggers updated_at
-- ---------------------------------------------------------------------------
create trigger t_contactos_updated before update on contactos for each row execute function set_updated_at();
create trigger t_compradores_updated before update on compradores for each row execute function set_updated_at();
create trigger t_proprietarios_updated before update on proprietarios for each row execute function set_updated_at();
create trigger t_angariacoes_updated before update on angariacoes for each row execute function set_updated_at();
create trigger t_tarefas_updated before update on tarefas for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: utilizador autenticado tem acesso total (instalação de um só consultor)
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'contactos', 'compradores', 'comprador_imoveis', 'comprador_documentos',
    'proprietarios', 'chamadas', 'angariacoes', 'angariacao_acoes', 'tarefas', 'metas',
    'metas_config', 'metas_semanas', 'visitas_externas', 'propostas_externas', 'sugestoes_mercado', 'particulares_decisoes'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "autenticado total" on %I for all to authenticated using (true) with check (true)',
      t
    );
  end loop;
end $$;

-- Imóveis do mercado: quem tem sessão lê; ninguém escreve pela app.
alter table imoveis_mercado enable row level security;
create policy "leitura geral" on imoveis_mercado for select to authenticated using (true);
alter table mercado_portais enable row level security;

-- Reportes: cada utilizador cria e vê só os seus (sem alterar nem apagar). A multiempresa junta-lhe a empresa.
alter table feedback enable row level security;
create policy "feedback: inserir" on feedback for insert to authenticated with check (user_id = (select auth.uid()));
create policy "feedback: ver os meus" on feedback for select to authenticated using (user_id = (select auth.uid()));
