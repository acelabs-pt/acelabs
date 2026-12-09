# CLAUDE.md - Cockpit

Complementa o `CLAUDE.md` da raiz (regras de marca, estilo e git valem aqui). Documentação completa em `LEIAME.md`.

O Cockpit é a app do Miguel (a única; a primeira versão `servicos/cockpit/` foi eliminada a 2026-11-29): app mobile tipo CRM
para agentes imobiliários (Next.js/Capacitor), foco em facilidade de uso no terreno. Ligada ao projeto Vercel `cockpit`.

## Supabase

- O Cockpit publicado (`cockpit-gamma-one.vercel.app`) usa o Supabase `gebqaxhwebsmoeqpzzzg`, que na consola se chama
  **"Cockpit - partilhado (ex-Ace Labs Demo)"** (renomeado a 2026-11-08; nos documentos antigos aparece como "Demo"). É o
  projeto único do Cockpit, com todas as empresas separadas por `empresa_id`: SQL novo do Cockpit corre-se SEMPRE aqui.
- O projeto `erxnqdadqbmfeyuwaybi` chama-se **"Cockpit ANTIGO - não usar (pré-multiempresa)"**: está parado, sem as migrações
  novas e sem nada ligado. Não correr SQL nele.
- Os outros projetos Supabase não são do Cockpit: `cpcv-engine` (`txlrzhltxrjkopjwrdsd`), `acelabs-torre`
  (`umsfewmuqqdfgffgksbg`, noutra organização) e `base_leads` (`nngmfmhwfezxfqtpyosr`, pausado, sem uso conhecido).

## Regras de SQL e multiempresa

- Cada tabela nova entra em `create_tables.sql`, nas duas listas de `migracao_multiempresa.sql` e nos dados de exemplo de
  `testes/unidade-multiempresa.mjs` (sem linhas de exemplo o teste falha). `npm run testar -- unidade-multiempresa` passa
  antes de qualquer push, e nunca se salta nem se desliga (é o teste de isolamento entre empresas).
- O SQL tem de poder correr duas vezes sem erro (`if not exists`, `drop policy if exists` antes de `create policy`).
- Nunca deixar uma regra "autenticado total" numa tabela do projeto partilhado: vê-se entre empresas.

## Trabalho a dois (Pedro e Miguel, cada um com o seu Claude)

- Antes do push: `git pull --rebase`. Nunca force-push.
- Não retirar funcionalidade que o outro fez sem combinar primeiro.
- O Git está desligado da Vercel: um push **não** põe nada no ar.

## Publicar (Cockpit e Torre)

**O Miguel também pode publicar (acesso dado pelo Pedro, confirmado pelo Miguel a 2026-11-30).** A equipa Vercel `acelabs1` só tem
o lugar do Pedro (um lugar para o Miguel custaria mais 20 USD/mês), por isso o acesso é por um token do Pedro, guardado em
`servicos/cockpit-app/.env.vercel` (fora do git, `VERCEL_TOKEN=...`). Usar assim, sem imprimir o token em lado nenhum:

```bash
set -a && . servicos/cockpit-app/.env.vercel && set +a
npx vercel@latest deploy --prod --scope acelabs1 --token "$VERCEL_TOKEN"   # na pasta servicos/cockpit-app ou servicos/torre
```

- O token tem o poder do Pedro na equipa: só deploys dos projetos `cockpit` e `torre`; não apagar nem alterar mais nada na Vercel.
- O `vercel link` reescreve o `.env.local` da pasta: guardar uma cópia antes e repô-la depois.
- Ordem: `git pull`, testes, SQL no Supabase partilhado **antes** do deploy (sem as tabelas novas a app publicada dá erro),
  deploy, e confirmar no endereço publicado.

**Só se o Miguel não tiver o token:** o Claude do Miguel faz o push e termina **sempre** a dizer ao Miguel "Avisa o Pedro para
fazer deploy", com uma mensagem de passagem pronta a enviar (commits, ficheiros SQL a correr por ordem, testes corridos, o que ver
no iPhone). Nunca dizer ao Miguel que as alterações "já estão no ar" só porque houve push. O Claude do Pedro, ao receber a
passagem, segue a ordem acima.
