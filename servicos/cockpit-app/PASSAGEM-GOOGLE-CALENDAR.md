# Passagem para o Claude do Miguel: Google Calendar no Cockpit (05/12/2026)

> **Estado: publicado** pelo Pedro (SQL, função, cron e app), já com os commits `cc2935c` e `ec608e2` do Miguel.
> Do teu lado só falta `git pull`. Não há SQL para correres nem nada para publicar.
> **Ainda por testar com uma conta Google real.** Não digas ao Miguel que está confirmado a funcionar.

## O que faz

Um só sentido, Cockpit -> Google. Cada consultor liga a sua conta em **Conta, Google Calendar**, e o que escolher passa para
um calendário "Visitas Cockpit", acertado de minuto a minuto (criar, mudar e apagar). Mudanças feitas no Google **não**
voltam para o Cockpit e são reescritas quando a marcação mudar no Cockpit.

Opções no cartão: visitas (ligado de partida), escrituras e CPCV, outras marcações, tarefas e follow ups, aviso do Google
(nenhum de partida, porque o Cockpit já avisa) e telefone do cliente na descrição (desligado de partida).
Na janela de uma tarefa ou marcação há "Adicionar ao Google Calendar" para juntar uma solta.

## O que tens de saber para não partir

- **O título decide a categoria** (só em marcações): começa por "Visita" = visita; contém "escritura" ou "CPCV" = escrituras.
  Se mudares os títulos das automações, ajusta `supabase/functions/_shared/visitas.ts` e `testes/unidade-visitas.ts`.
- Os ecrãs não chamam o Google: gravam em `tarefas` como sempre, e a função `google-calendar` compara de minuto a minuto.
  Qualquer ecrã novo que crie, mude ou apague tarefas fica coberto sem código a mais.
- `tarefas` tem duas colunas novas: `criado_por` (de quem é a visita) e `google_incluir`. As tarefas antigas não têm autor e
  só passam em empresas com uma única pessoa.
- `google_ligacoes` e `google_eventos` **não entram nas listas de `migracao_multiempresa.sql`, de propósito**: a regra "da
  minha empresa" deixaria um colega ler a chave do Google de outro. Não têm nenhuma regra de acesso; a app só usa as funções
  `google_estado`, `google_opcoes` e `google_guardar_opcoes`. Nunca lhes dês uma política para `authenticated`.
  O isolamento está testado em `unidade-multiempresa`.
- SQL: `migracao_google_calendar_sync.sql` (pode correr-se outra vez).
- `middleware.ts` deixa `api/google/` de fora e `next.config.mjs` reencaminha `/api/google/callback` para a função.
- Regresso do Google: a função redireciona para `/google-ligado` (página pública, `app/google-ligado/`). No Android o
  `AndroidManifest.xml` tem um link da app para `/google-ligado` e `/convite/` (verificado por `public/.well-known/assetlinks.json`,
  com a impressão digital da chave `cockpit-release.keystore`); a `PonteNativa` leva o regresso para `/conta`. Exige APK novo.
- Código principal: `components/GoogleCalendar.tsx`, `components/calendario/BotaoGoogle.tsx`,
  `supabase/functions/google-calendar/index.ts`.
- Testes: `npm run testar -- unidade-visitas unidade-multiempresa`.

## Google Cloud

Projeto `cockpit-calendario`, na conta do Pedro da Ace Labs, app "em produção", permissão `calendar.app.created`
(classificada pela Google como não sensível). As credenciais estão nos segredos do Supabase e num ficheiro local do Pedro,
fora do git.

## Por fazer

- Teste real, incluindo num iPhone com o Cockpit no ecrã principal (é onde o regresso do Google pode falhar).
- Falar do Google Calendar na política de privacidade (`site/privacidade-cockpit.html`).
- Na app das lojas o cartão aparece e a autorização abre no browser do telemóvel (o Google recusa o login dentro do WebView). Por testar num APK/iPhone reais.
- Dois sentidos (trazer do Google as mudanças de hora): por decidir.
