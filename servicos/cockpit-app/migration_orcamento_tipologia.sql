-- Orçamento por tipologia do comprador (R6, 2026-12-01): por exemplo T2 até 250 000 € e T3 até 320 000 €.
-- Lista de { "tipologia": "T2", "valor": 250000 }. Vazia = só conta a expectativa de valor, como antes.
-- Correr no projeto partilhado do Cockpit (gebqaxhwebsmoeqpzzzg) ANTES de publicar o código. Pode correr-se duas vezes.
-- Coluna nova numa tabela que já existe: herda as regras de acesso por empresa, não é preciso mexer nas políticas.

alter table public.compradores add column if not exists orcamentos jsonb not null default '[]'::jsonb;
