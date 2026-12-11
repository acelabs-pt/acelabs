# Cockpit: instalar para um cliente

Modelo: **um projeto Supabase e uma instalação por cliente** (consultor individual). Nada se partilha entre clientes.
Cada cliente tem o seu endereço, a sua base de dados e os seus utilizadores. Fazer esta lista por ordem.

## 1. Base de dados (Supabase)

1. Criar um projeto novo com o nome do cliente, numa região da UE (ex.: Irlanda, `eu-west-1`).
2. No **SQL Editor**, correr por esta ordem, cada ficheiro uma vez:
   1. `create_tables.sql`
   2. `migracao_zonas_correspondencias.sql`
   3. `migracao_escala.sql`
   4. `migracao_seguranca.sql` (só membros convidados veem dados; ler o topo do ficheiro antes)
   5. `migracao_notificacoes.sql` (só a parte de cima; ver a secção das notificações)
   6. `migracao_apagar_conta.sql` ("Apagar a minha conta" em Conta; a Apple exige-o na App Store)
   Atalho para um projeto novo e vazio: `npm run sql` junta os seis ficheiros, pela ordem certa, em `instalar_tudo.sql` (fora do git), para colar de uma vez.
3. **Segurança, antes de ligar o SMTP:** em Authentication (Sign In / Providers), **desligar "Allow new users to sign up"**.
   Vem ligado por defeito e, com o SMTP a funcionar, qualquer pessoa com a chave pública (que está no browser) podia criar
   conta. Os convites continuam a funcionar com o registo desligado. Confirmar: `GET <Project URL>/auth/v1/settings`
   com a chave anon tem de dizer `"disable_signup": true`.
4. Copiar o **Project URL** e a chave **anon** (Settings, API). Estas duas vão para a Vercel. A chave `service_role` **nunca** vai para a Vercel nem para o repositório.
5. **Confirmar tudo de uma vez:** com o `.env.local` a apontar para este projeto, `npm run seguranca`. Diz que migrações
   faltam correr e que definições de segurança estão por mudar, e só usa a chave pública (não altera nada).
   Tem de acabar em "Tudo em ordem.".

## 2. Emails de convite e de recuperação de password

O Supabase traz um serviço de email de teste que só entrega a pessoas da própria equipa Supabase e limita os envios.
**Para clientes reais é preciso configurar um SMTP próprio** (Authentication, SMTP Settings). Usar o Resend, que já temos com o
domínio `acelabs.pt` verificado: servidor `smtp.resend.com`, porta `465`, utilizador `resend`, password a chave da API do Resend,
remetente `cockpit@acelabs.pt`. (Confirmar estes passos nas páginas do Supabase e do Resend, podem mudar.)

Em **Authentication, URL Configuration**:
- **Site URL**: o endereço da app deste cliente.
- **Redirect URLs**: o endereço da app e `<endereço>/nova-password`. Para testar em local, acrescentar `http://localhost:3001/**` e tirar depois.

Em **Authentication, Emails, Templates**, trocar os textos em inglês pelos de `emails/`:

| Modelo do Supabase | Assunto | Corpo |
| --- | --- | --- |
| Invite user | Convite para o teu Cockpit | `emails/convite.html` |
| Reset password | Recuperar a password do Cockpit | `emails/recuperar.html` |

## 3. Publicar (Vercel)

1. Projeto novo na Vercel, a partir da pasta `servicos/cockpit-app`.
2. Variáveis de ambiente: `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (as do projeto **deste** cliente).
3. Depois do primeiro deploy, confirmar o endereço no Supabase (passo 2).

## 4. Dar acesso ao cliente

Convidar por email. O cliente abre o link e escolhe a própria password. Não se partilha nenhuma password.

```
SUPABASE_SERVICE_ROLE_KEY=<chave service_role deste cliente> \
NEXT_PUBLIC_SUPABASE_URL=<url deste cliente> \
node scripts/convidar.mjs ana@exemplo.pt https://endereco-da-app-do-cliente
```

A chave de administrador fica só no ambiente do terminal, nunca num ficheiro que vá para o Git.
O cliente pode depois mudar a password, ou recuperá-la, em **Conta** e em **Esqueci a password**.

## 5. Primeiros dados

- Em **Conta, Importar lista** (ou no botão +): carregar as listas de compradores, proprietários e angariações
  a partir de Excel (`.xlsx`) ou CSV. Há modelos para descarregar na própria página. A importação não usa IA.
- Pôr as metas do ano no Dashboard.

## 6. Instalar no telemóvel

Abrir o endereço no telemóvel: no iPhone, Safari, Partilhar, Adicionar ao ecrã principal; no Android, Chrome, Instalar app.
Não passa pelas lojas.

## 7. Antes de entregar, confirmar

- Fazer login, sair e voltar a entrar.
- O convite chega ao email do cliente e o link abre "Escolhe a tua password".
- Criar um comprador com zona e uma angariação na mesma zona: aparece o alerta no Dashboard.
- Marcar uma tarefa como feita e adiá-la com o gesto de deslizar.

## 8. Notificações no telemóvel (push)

Funcionam no Android e no iPhone (iOS 16.4 ou mais recente). No iPhone **só com o Cockpit instalado no ecrã principal e
aberto pelo ícone**, e só num endereço com HTTPS (a Vercel já dá). O consultor liga-as em Conta, "Ativar notificações".

1. Gerar as chaves deste cliente: `node scripts/gerar-vapid.mjs`. Guardar as três linhas fora do repositório.
2. Na Vercel: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`. Voltar a publicar.
3. No Supabase, SQL Editor: correr `migracao_notificacoes.sql` (só a parte de cima; a parte comentada é o passo 5).
4. Testar: no telemóvel, Conta, "Ativar notificações" e depois "Enviar teste".
5. Lembretes automáticos (30 minutos antes de cada evento e resumo das tarefas às 08:30): publicar a função
   `supabase/functions/enviar-lembretes` com a CLI do Supabase (`supabase functions deploy enviar-lembretes --no-verify-jwt`),
   definir os segredos (`supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=... CRON_SECRET=<texto aleatório>`),
   ligar as extensões `pg_cron` e `pg_net` e correr o bloco comentado no fim de `migracao_notificacoes.sql` com o
   `PROJECT_REF` e o `CRON_SECRET` deste cliente.

Trocar as chaves VAPID obriga cada telemóvel a voltar a ligar as notificações. `npm run seguranca` confirma se a tabela existe.

## 9. App para o iPhone (Capacitor)

A app da App Store é uma casca nativa (`ios/`) que abre o endereço publicado (`cockpit.acelabs.pt`), por isso as
correções de ecrã chegam pela Vercel, sem nova revisão da Apple. A parte nativa está em `lib/nativo.ts` (push, Face ID,
agenda, contactos, partilha, vibração) e `components/PonteNativa.tsx`; configuração em `capacitor.config.ts`.
Dentro da app a página fica marcada `<html data-app="nativa">` e o que tem `data-so-web` (instruções de instalar) esconde-se.

**No Mac (do Miguel), uma vez:**
1. `git pull`, depois em `servicos/cockpit-app`: `npm install`.
2. `npm run cap:sync` (copia a configuração para o projeto iOS). Para testar contra o computador em vez da produção:
   `CAP_SERVER_URL=http://<ip do PC>:3001 npm run cap:sync`.
3. `npm run cap:abrir` abre o Xcode. Em **Signing & Capabilities**: escolher a equipa Apple; confirmar que aparecem
   **Push Notifications** e **Associated Domains** (vêm do `App.entitlements`). Correr num iPhone ou no simulador.
4. Cada vez que se acrescentar um plugin ou mudar `capacitor.config.ts`: `npm run cap:sync`.
5. Se se mexer nas permissões ou entitlements: editar `scripts/configurar-ios.mjs` e correr `node scripts/configurar-ios.mjs`.

**Antes de publicar (a fazer):** trocar `TEAMID` em `public/.well-known/apple-app-site-association` pelo Team ID da conta
Apple; pôr o ícone de 1024x1024 em `ios/App/App/Assets.xcassets/AppIcon.appiconset`; chave APNs (.p8) da conta Apple.

**Piloto pelo TestFlight (antes da App Store):** plano, textos e lista de testes em `docs/cockpit-testflight-piloto.md`.

**Notificações nativas:** `migracao_notificacoes.sql` já aceita aparelhos `ios`. Publicar as funções `enviar-teste` e
`enviar-lembretes` (usam `supabase/functions/_shared/push.ts`) e acrescentar aos segredos da função: `APNS_KEY_ID`,
`APNS_TEAM_ID`, `APNS_KEY_P8` (conteúdo do .p8), `APNS_TOPIC=pt.acelabs.cockpit`, `APNS_ENV=sandbox` (compilações a partir do Xcode no iPhone) ou `production` (TestFlight e loja).

**Estado:** escrito e a compilar em TypeScript; a web comporta-se bem dentro do invólucro (`npm run testar -- nativo`, que
simula o WebView do iOS). **Ainda não testado num iPhone nem no simulador:** Face ID, agenda, contactos, partilha, push
nativo e o envio à Apple, e a navegação para o endereço remoto com a ponte nativa. Convém confirmar tudo isto no primeiro dia com o Mac.
Ligado na interface: Face ID ao abrir a app e ao voltar depois de 1 minuto (opção em Conta, `components/BloqueioFaceId.tsx`),
"Escolher do telemóvel" no novo comprador, "Partilhar" no relatório do proprietário, "Pôr no telemóvel" na agenda do iPhone, vibração
ao concluir tarefas e notificações. **Se um plugin nativo faltar no projeto iOS** (esquecido o `npm run cap:sync`), o Face ID
deixa de bloquear em vez de congelar a app (o Capacitor entra num ciclo infinito ao chamar um plugin que não existe).

### 9b. App para Android (APK)

A casca Android (`android/`, também no repositório) é a mesma ideia da do iPhone: abre `cockpit.acelabs.pt` num WebView, com as
funções nativas pelos mesmos plugins (push, impressão digital ou rosto, agenda, contactos, partilha). `npm run cap:sync`
atualiza as duas plataformas. Ícones e ecrã de arranque já são os do Cockpit; o `applicationId` é `pt.acelabs.cockpit`.

**Compilar o APK (qualquer PC com Java 21 e o Android SDK 36; no do Pedro estão em `C:Userspedroandroid-tools`):**
1. `npm run cap:sync`.
2. Em `android/`, criar `local.properties` com `sdk.dir=C:/caminho/do/sdk` (não vai para o git) e correr
   `./gradlew assembleDebug` (com `JAVA_HOME` no Java 21). O ficheiro sai em `android/app/build/outputs/apk/debug/app-debug.apk`.
3. Instalar: copiar o APK para o telemóvel e abri-lo (aceitar "instalar apps desconhecidas"), ou `adb install -r app-debug.apk`.
   Para testar contra o PC: `CAP_SERVER_URL=http://<ip do PC>:3001 npm run cap:sync` antes de compilar.

**Notificações no Android (FCM)** precisam de um projeto Firebase (gratuito) da Ace Labs:
1. console.firebase.google.com, criar o projeto, acrescentar uma app Android com o nome de pacote `pt.acelabs.cockpit`.
2. Descarregar o `google-services.json` para `android/app/` (**fora do git**, já está no .gitignore) e voltar a compilar.
3. Em Definições do projeto, Contas de serviço, gerar uma chave privada nova (JSON). Guardá-la como segredo da função:
   `supabase secrets set FCM_SERVICE_ACCOUNT="$(cat chave.json)"` e publicar de novo `enviar-teste` e `enviar-lembretes`.
4. No Supabase correr `migracao_notificacoes.sql` outra vez (acrescenta o tipo `android` e a função `registar_push_nativo`).
Sem o `google-services.json` a app funciona na mesma, só não recebe notificações.

**Antes de pôr na Google Play (a fazer):** conta de programador Google (25 USD, uma vez; para empresa pede também D-U-N-S),
chave de assinatura própria (`keytool -genkey` e `android/keystore.properties`, nunca no git), `./gradlew bundleRelease`
(ficheiro .aab) e a ficha da loja. Para o piloto chega distribuir o APK diretamente.

**Estado:** o APK de debug compila e o manifesto está validado (permissões, nome, ícone). **Ainda não testado num telemóvel
nem num emulador:** arranque, impressão digital, agenda, contactos, partilha e push.

## 10. Um só deploy para vários clientes (escolha do cliente por código)

Para a app da App Store (e para um único `cockpit.acelabs.pt`), em vez de um deploy por cliente: na Vercel define-se UMA variável
`COCKPIT_CLIENTES` com a lista, e cada pessoa escreve o código da sua empresa no primeiro arranque.

```
COCKPIT_CLIENTES=[{"codigo":"alvorada","nome":"Alvorada Imóveis","url":"https://xxx.supabase.co","anon":"<chave anon>"}]
```

- Só a chave pública (anon). **Nunca** a service_role. Cada cliente continua com o seu Supabase e os seus dados.
- Sem `COCKPIT_CLIENTES` tudo funciona como antes, com `NEXT_PUBLIC_SUPABASE_URL` e `_ANON_KEY` fixos (um deploy por cliente).
- O código escolhido fica num cookie (`cockpit-cliente`, 1 ano). Quem ainda não escolheu vai para `/cliente`; no login há "Mudar de empresa".
- Convites: o link do email tem de abrir `https://cockpit.acelabs.pt/convite/<código>`, que escolhe o cliente e segue para escolher a password.
  Acrescentar `https://cockpit.acelabs.pt/convite/*` aos Redirect URLs do Supabase desse cliente. A plataforma de controlo faz isto sozinha
  se o cliente tiver o campo "código na app" preenchido (na função `admin`, o segredo `APP_CODIGO`).
- As chaves VAPID das notificações web são as mesmas para todos os clientes do deploy.
- A política de segurança de conteúdos aceita só o Supabase de cada cliente da lista (`next.config.mjs`): mudar a lista pede novo deploy.
- Gerar o valor sem erros de JSON: `npm run clientes` lê `clientes-cockpit.json` (fora do git), confere cada entrada e imprime a
  linha para colar na Vercel. Recusa a chave `service_role`, e a app também ignora uma entrada com essa chave (`eChaveSecreta` em `lib/clientes.ts`).
- Teste: `npm run testar -- clientes` (arranca o seu próprio servidor na porta 3003).

## 11. Apagar a conta

Em Conta, "Apagar a minha conta" chama a função `apagar_minha_conta()` (`migracao_apagar_conta.sql`), que apaga o utilizador e, em cascata,
o registo de membro e os aparelhos de notificações. Os contactos, compradores e angariações ficam na empresa (são dados dela, partilhados
pelos membros). Não deixa apagar o último membro. Ainda por testar contra um Supabase com a migração corrida.

## 13. Um projeto Supabase partilhado, com várias empresas (o modelo a usar)

**Decisão (2026-10-30):** o Cockpit passa a correr num só projeto Supabase, com todos os clientes lá dentro, separados por
`empresa_id`. É mais barato (sem custo fixo por cliente), um cliente novo demora minutos e as migrações correm uma só vez.
Os projetos "um Supabase por cliente" das secções anteriores continuam a funcionar (uma base com uma só empresa
comporta-se como antes). O CPCV mantém um projeto por cliente.

- `migracao_multiempresa.sql` (a última de `npm run sql`): cria `empresas`, liga cada membro a UMA empresa (`membros.empresa_id`),
  põe `empresa_id` em todas as 14 tabelas de dados e troca a regra de acesso para "da minha empresa". Os pedidos da app não
  mudam: a base de dados filtra sozinha, e a empresa é preenchida sozinha em cada INSERT. Em bases que já tinham dados, tudo
  passa para uma empresa chamada `padrao`.
- **Isolamento:** `npm run testar -- unidade-multiempresa` corre as migrações reais num Postgres em memória e prova, nas 14 tabelas,
  que uma empresa não vê, não altera, não apaga nem passa linhas para outra, que quem não é membro não vê nada, que uma empresa
  suspensa perde o acesso, e que a migração de uma base antiga e duas corridas seguidas são seguras. **Nunca saltar este teste.**
- Gerir empresas: `node scripts/empresa.mjs listar | criar <código> "<nome>" | suspender | reativar | apagar <código> --confirmo`
  (`--env .env.xxx` para outro projeto). Convidar: `node scripts/convidar.mjs <email> <endereço da app> <código da empresa>`.
- **Quem escreve com a chave de administrador** (scripts, testes, plataforma de controlo) tem de indicar a empresa quando existe
  mais do que uma: sem `empresa_id` o INSERT falha de propósito, nunca escolhe uma ao acaso. Com uma só empresa usa essa.
- **Plataforma de controlo:** cada cliente leva o campo "código da empresa". Com ele, só vê e só mexe em contas dessa empresa
  (recusa agir sobre contas de outra), e o código vai dentro do pedido assinado à função `admin`.
- Notificações: `enviar-lembretes` envia a cada empresa só os lembretes das suas tarefas, para os aparelhos dos seus membros.
- Uma empresa **suspensa** (`suspensa = true`) deixa de ver dados; nada se apaga. Apagar uma empresa apaga os dados dela
  (cascata) e o `apagar` do script apaga as contas de login dos membros.
- A demonstração da Apple vive numa empresa própria (`demo`) dentro do mesmo projeto, com a conta de revisão como membro.
- Como o projeto é único, **não se usa `COCKPIT_CLIENTES` nem o ecrã do código da empresa**: a Vercel só leva
  `NEXT_PUBLIC_SUPABASE_URL` e `_ANON_KEY`. (A escolha por código continua no código para quem precisar de projetos separados.)
- Limitações conhecidas: restaurar a cópia de segurança de UM cliente isoladamente é trabalhoso (a cópia é do projeto inteiro);
  uma linha pode apontar para o id de uma linha de outra empresa (não lê nada, os ids não se adivinham), mas não há verificação
  entre tabelas.

**Para migrar um projeto que já existe:** correr `migracao_multiempresa.sql` no SQL Editor, `node scripts/empresa.mjs listar`
para confirmar a empresa `padrao`, e `npm run seguranca` (tem de acabar em "Tudo em ordem.").

## 12. Montar o projeto Demo (e a conta de revisão), passo a passo

O Demo serve a Apple (TestFlight e App Store) e as demonstrações. Dados só fictícios. Sempre ligado, projeto Supabase próprio.

1. Supabase, Project Settings, API: anotar o URL, a chave `anon` e a `service_role`.
2. Criar `servicos/cockpit-app/.env.demo` (fora do git, nunca partilhar):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<referência>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon>
   SUPABASE_SERVICE_ROLE_KEY=<service_role>
   DEMO_PERMITIDO_EM=<referência, a parte antes de .supabase.co>
   ```
3. `npm run sql` e colar `instalar_tudo.sql` no SQL Editor do Demo (Run). Cria tabelas, segurança, notificações e apagar conta.
4. Supabase, Authentication, Sign In / Providers: desligar "Allow new users to sign up".
5. `node scripts/verificar-seguranca.mjs .env.demo` tem de acabar em "Tudo em ordem.".
6. Semear a carteira fictícia: `npx tsx --tsconfig tsconfig.json scripts/demo.ts` (usa o `.env.demo`; `--limpar` apaga o que criou).
7. Conta de revisão: `node scripts/revisao-apple.mjs` (email `revisao.apple@acelabs.pt`, ou outro como argumento). Imprime a
   password uma vez e guarda-a em `.demo-revisao.txt` (fora do git). Ir para as notas de revisão do TestFlight e da App Store.
8. No projeto partilhado (secção 13) não há lista de clientes: o `demo.ts` e o `revisao-apple.mjs` usam a empresa `demo` (criada
   sozinha). Se o Demo foi montado ANTES da migração multiempresa, depois de a correr: `node scripts/empresa.mjs renomear padrao demo "Ace Labs Demo"`.
   (`npm run clientes` e `COCKPIT_CLIENTES` só servem para o modo de projetos separados.)
9. SMTP (Resend) e Redirect URLs do Demo: secções 2 e 10 acima.

## 14. Reportar um problema (beta)

Botão redondo no canto inferior esquerdo de todos os ecrãs (e entrada na página Ajuda). Ao tocar, tira uma captura do ecrã
(`modern-screenshot`) e abre uma folha com texto, a captura (retirar ou trocar por uma imagem da galeria) e um áudio de até 2
minutos. Código em `components/ReportarProblema.tsx` e `lib/reportar.ts`.

Para ligar num projeto que já existe (o partilhado), por esta ordem:
1. SQL Editor: `migration_feedback.sql` (tabela `feedback` com empresa, regras "só os meus", e o bucket privado `feedback` do
   Storage, 8 MB por ficheiro, só imagens e áudio). Pode correr-se duas vezes. Num projeto novo a tabela já vem em
   `create_tables.sql` + `migracao_multiempresa.sql`, mas o bucket só nasce com `migration_feedback.sql`.
2. Segredo da função: `supabase secrets set RESEND_API_KEY=...` (a mesma chave do Resend, domínio acelabs.pt verificado).
   Opcional: `FEEDBACK_PARA=pedro@acelabs.pt,miguel@acelabs.pt` (é o que usa por omissão).
3. Publicar: `supabase functions deploy avisar-feedback` (com verificação de sessão, o normal).
4. Testar: carregar no botão, escrever "teste" e enviar. Chega um email com a captura e o áudio (links de 7 dias).

Os utilizadores só criam reportes na sua empresa e só veem os seus; não alteram nem apagam. Os ficheiros só se escrevem dentro
da pasta da empresa e ninguém os lê pela app: os sócios leem pelo email (links assinados) ou com a chave de administrador.
Se a função ou o Resend falharem, o reporte fica gravado na mesma. App nativa: o microfone precisa de `NSMicrophoneUsageDescription`
(iOS, `scripts/configurar-ios.mjs`) e de `RECORD_AUDIO` (Android, manifesto); só entram na app das lojas numa compilação nova.

## 15. Imóveis do mercado

A ficha de cada comprador mostra anúncios que lhe podem servir. Os anúncios entram pelos alertas por email dos portais e ficam numa tabela comum a
todas as empresas (`imoveis_mercado`); as sugestões (`sugestoes_mercado`) são de cada empresa.

`integracoes/alertas-gmail.gs` (Google Apps Script, de 15 em 15 min) envia cada email novo para `POST /api/mercado/recolher`,
com `Authorization: Bearer <MERCADO_SEGREDO>`. Não se usa nenhuma API dos portais.

A rota escreve pela função SQL `mercado_registar`, protegida pelo segredo (a base só guarda a impressão sha256). A
`service_role` não vai para a Vercel. O cruzamento com os compradores está em SQL (`mercado_serve`: zona,
tipo, tipologia, preço até 10% acima do orçamento); a IA só dá a nota e a explicação (`/api/mercado/sugerir`).

Variáveis na Vercel: `MERCADO_SEGREDO` (obrigatória) e `ANTHROPIC_API_KEY` (sem ela as sugestões aparecem sem nota). A chave da Anthropic é própria do Cockpit (nome `cockpit-imoveis`), separada da do CPCV; em local fica em `.env.mercado.local`. Para avaliar, vão as notas do consultor e os dados dos anúncios, não o nome do comprador.

Zonas sem alertas: de hora a hora a rotina do Gmail chama `/api/mercado/zonas` (função `mercado_zonas_sem_alertas`, com o mesmo segredo) e manda um email a `AVISAR_PARA` (por omissão pedro@acelabs.pt) com as zonas onde há compradores a procurar e não chega nenhum alerta há 14 dias, e o link da pesquisa a guardar no idealista. Cada zona é lembrada no máximo uma vez por semana. As mensagens de alerta já lidas vão para o lixo ao fim de 30 dias, uma a uma (nunca a conversa inteira).

Falhas: se o Cockpit não responder ou recusar o segredo, a rotina pára sem avançar (nenhum alerta se perde) e à 3.ª volta seguida manda um email a `AVISAR_PARA` (depois um por dia, se continuar). Um email com um problema só dele (remetente desconhecido, vazio, grande demais) é posto de parte com a etiqueta "Cockpit/sem anúncios" e a fila segue. A lógica da rotina está testada em `testes/unidade-alertas-gmail.mjs` (Gmail e Cockpit simulados).

Estado em produção (só lê): `node integracoes/estado-mercado.mjs` mostra os anúncios por portal, o que entrou hoje, as sugestões por empresa e as zonas sem alertas. Trocar o segredo: `node integracoes/mercado-segredo.mjs trocar` e seguir os passos que escreve (Supabase, Vercel, rotina do Gmail).

Instalar, por esta ordem:

1. Correr `migration_imoveis_mercado.sql` no Supabase partilhado, **antes** do deploy.
2. `node integracoes/mercado-segredo.mjs sql` e correr o SQL que sai.
3. `node integracoes/mercado-segredo.mjs segredo | vercel env add MERCADO_SEGREDO production`, juntar as outras variáveis e fazer deploy.
4. Na caixa de email dos alertas, guardar pesquisas nos portais com aviso por email.
5. Em script.google.com, com essa conta, colar `integracoes/alertas-gmail.gs`, definir as propriedades `COCKPIT_URL` e
   `MERCADO_SEGREDO` e correr `instalar`.

Testes: `npm run testar -- unidade-mercado unidade-mercado-sql unidade-multiempresa`.
Ensaio local sem Supabase real: `node local/arrancar.mjs` e depois `node local/alerta-exemplo.mjs real`.

Ainda não há: aviso no telemóvel quando entram imóveis novos (a coluna `sugestoes_mercado.avisada` já existe).

### Vendas particulares e saúde da recolha (2026-12-09)

`migration_particulares.sql` (correr no Supabase partilhado depois da `migration_imoveis_mercado.sql`; repete sem erro):

- **Pesquisas "Particulares".** Nos portais, as pesquisas guardadas só com particulares têm um nome começado por "Particulares"
  (ex. "Particulares Braga"). Quando o assunto do email de alerta traz essa palavra, a rota de recolha marca todos os anúncios
  desse email como particulares (`dePesquisaDeParticulares` em `lib/mercado.ts` e a função SQL `mercado_marcar_particulares`,
  que também marca os que já estavam na base). Sem a função instalada, a recolha continua e só fica um aviso na resposta.
- **Portal calado.** Um gatilho em `imoveis_mercado` guarda em `mercado_portais` a hora do último anúncio de cada portal.
  A rota `/api/mercado/zonas` devolve também `portais_parados` (calados há mais de 36 horas, mas com alertas nos últimos 14 dias)
  e a rotina do Gmail manda um email por portal, no máximo um por dia. É preciso colar outra vez `integracoes/alertas-gmail.gs`.
- **Decisões sobre particulares** (`particulares_decisoes`, por empresa, nas listas da multiempresa): para o bloco
  "Vendas particulares na tua zona", no topo dos Proprietários (`components/mercado/VendasParticulares.tsx`, regras em
  `lib/particulares.ts`): anúncios de particulares nos concelhos onde o agente tem compradores ou proprietários, sem os que
  já estão no CRM. "Adicionar" cria o contacto e o proprietário em "lead" (nome provisório "Particular - T2 Braga", link, zona,
  tipologia e valor); "Ignorar" esconde-o só para esta empresa, com "Desfazer". Ensaio local: `node local/alerta-exemplo.mjs particulares`.
- **Na Torre** (página Uso): por portal, anúncios ativos, particulares, novos nos últimos 14 dias e o último anúncio. Vem na ação
  `uso` da função `gerir-acessos` (`supabase/functions/gerir-acessos/mercado.ts`), por isso a função tem de ser publicada outra vez.

## 16. Preparar chamada com IA (2026-12-11, por publicar)

Na ficha do comprador e do proprietário, por baixo dos botões de contacto, "Preparar chamada": antes de ligar, a IA (Claude Haiku,
a mesma chave `ANTHROPIC_API_KEY` dos Imóveis do mercado, já na Vercel) lê a ficha, as últimas chamadas, as tarefas e os imóveis
enviados e diz onde está o cliente, o objetivo da chamada, o que falar, o que perguntar e o que evitar. Não grava nada; sem SQL novo.

Código: `lib/assistente-ia.ts` (pedido à IA), `lib/assistente-contexto.ts` (lê a ficha com a sessão do agente, por isso a RLS
isola as empresas; o browser só manda o id), `app/api/ia/preparar`, `components/ia/`. À IA nunca vai telemóvel nem email, e
do nome só o primeiro. Custo: menos de um cêntimo por pedido.

## O que ainda não existe

- **Vários utilizadores no mesmo cliente** (agência com agentes e gestor): hoje quem entra vê tudo. Está desenhado, não construído.
- **Pedidos de acesso e de apagamento de dados de uma pessoa**: na ficha de cada comprador e proprietário há "Exportar os dados deste contacto" (descarrega um ficheiro JSON com tudo o que a app guarda sobre a pessoa) e "Apagar". Falta o contrato de tratamento de dados com o cliente, que é o que os enquadra.
- Contrato de tratamento de dados e política de privacidade publicada: ver `docs/privacidade-rascunho.md`.

## Google Calendar (visitas)

Ligação num só sentido (Cockpit -> Google): cada consultor liga a sua conta em Conta, e as marcações cujo título começa por
"Visita" passam para um calendário "Visitas Cockpit", acertado de minuto a minuto. Permissão pedida:
`calendar.app.created` (o Cockpit só mexe no calendário que cria).

Para pôr a funcionar, por esta ordem:

1. Google Cloud: projeto, Calendar API ativa, ecrã de consentimento "em produção" (em "Testing" a ligação cai ao fim de
   7 dias) e cliente OAuth Web com o regresso `https://cockpit.acelabs.pt/api/google/callback`.
2. Correr `migracao_google_calendar_sync.sql` no Supabase.
3. `supabase secrets set GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=...` e
   `supabase functions deploy google-calendar --no-verify-jwt`.
4. Correr o `cron.schedule` comentado no fim do SQL.
5. Deploy da app (o regresso do Google passa por um rewrite em `next.config.mjs`).

Por fazer: testar na app das lojas (o cartão aparece lá e a autorização abre no browser do telemóvel, porque o Google recusa o login
dentro do WebView; ao voltar à app o estado é relido); falar do Google Calendar na política de privacidade; pedir a verificação do Google se aparecer o aviso.
Testes: `npm run testar -- unidade-visitas unidade-multiempresa`.

Estado (2026-12-05): publicado (SQL, função, cron `google-calendar` e app). Projeto Google Cloud `cockpit-calendario`, na conta
`pedro@acelabs.pt`, app "em produção", cliente OAuth "Cockpit web"; credenciais em `.env.google` (fora do git) e nos
segredos do Supabase. A permissão é classificada pela Google como não sensível. Falta o teste com uma conta real.

Opções do consultor e botão na janela da tarefa publicados a 2026-12-05. Ver PASSAGEM-GOOGLE-CALENDAR.md.

### Procurar imóveis, quase certos e envio (2026-12-08)

- **Ecrã "Procurar imóveis"** (`/imoveis`): 10 anúncios de cada vez para os compradores que ainda procuram,
  a revezar entre eles, com filtro por comprador. Deslizar para a direita envia por WhatsApp, para a esquerda remove; há "Desfazer".
- **Quase certos** (`lib/mercado-quase.ts`): com menos de 5 anúncios certos, juntam-se até 12 que falham uma coisa só (outra
  freguesia do concelho, até 20% acima do orçamento, ou um quarto a menos). O concelho e o tipo nunca se alargam. Aparecem
  identificados, não geram avisos e a IA dá-lhes no máximo 7. A mesma conta esconde sugestões antigas que deixaram de servir.
- **Enviar** um anúncio regista-o na lista de imóveis do comprador e passa um lead a "Imóveis enviados" (`lib/mercado-envio.ts`).
- **Formulário do comprador:** mostra quantos anúncios servem enquanto se preenche (sem IA) e a zona escolhida conta mesmo sem
  carregar em "Adicionar zona".
- **Custo da IA** (medido a 2026-12-08, claude-haiku-5-5): cerca de 0,0012 USD por avaliação de 12 anúncios.

### Melhorias de uso (2026-12-09)

- **Envio confirmado:** abrir o WhatsApp já não marca como enviado. Ao voltar à app pergunta "Enviaste X a Nome?" e só o
  "Sim, enviei" regista (`components/mercado/envio.tsx`, guarda o pedido em `sessionStorage` durante 3 horas).
- **Vários de uma vez:** "Escolher vários" em `/imoveis` (ou "Enviar vários de uma vez" na ficha, `/imoveis?c=<id>&varios=1`)
  junta imóveis do mesmo comprador numa só mensagem numerada. As mensagens levam o preço.
- **Motivo ao remover:** "Porque não serve?" (Caro, Zona, Estado, Tipologia, Pequeno, Já viu) grava `motivo_descarte` em
  `sugestoes_mercado`; os últimos 15 motivos do comprador vão para a IA na avaliação seguinte.
- **Notas baixas escondidas:** abaixo de 5/10 ficam atrás de "Ver mais N com nota baixa".
- **Cartões compactos** em `/imoveis`: tocar abre os botões; a dica de deslizar só aparece nas 3 primeiras visitas.
- O "porque" da IA já não repete preço, tipologia, área nem zona (estão no cartão).
