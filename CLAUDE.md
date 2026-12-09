# Ace Labs - contexto do projeto

Empresa de serviços de IA para pequenos empresários (sócios: Miguel e Pedro Roque), foco de arranque no setor imobiliário.
Nome: **Ace Labs** (não usar "IGNITE", nome antigo). Domínio: **acelabs.pt** (o `.com` e o `.ai` são de terceiros, não tentar
registar).

- Modelo: projetos à medida (consultoria + automação), não SaaS.
- Segmentos em teste: agências imobiliárias e investidores/gestores de património. Aquisição: outbound frio.

## Regras de resposta

- Responder sempre em português de Portugal, de forma direta e concisa.

## Estrutura da pasta

Cada pasta em `servicos/` tem um LEIAME.md ou README.md; as que têm `CLAUDE.md` próprio (cockpit-app, cpcv-engine, torre)
carregam-no quando se trabalha lá.

- `site/` - site público, estático (ver Arquitetura). O ficheiro tem de se chamar sempre `index.html` (um upload pela interface
  web do GitHub já o deixou como `index (15).html` e partiu o site: usar sempre git normal).
- `docs/` - plano de negócio, briefing, pacotes, manuais e guias (html/pdf/md). `docs/piloto-alvorada/`: proposta, app demo e
  powerpoint de um piloto para um cliente hipotético ("Alvorada Imóveis"), material de vendas de exemplo.
  `docs/privacidade-rascunho.md`: rascunho da política de privacidade (não publicado).
- `servicos/cockpit-app/` - **o Cockpit**: app mobile tipo CRM para agentes imobiliários (Next.js/Capacitor), feita pelo Miguel.
- `servicos/cpcv-engine/` - **CPCV com IA** (secção `/cpcv`): o agente larga documentos/texto, a IA (Claude Haiku) extrai os
  dados e pergunta o que falta por chat, a gestora de processos aprova e a plataforma gera o CPCV em PDF e Word. Tem por cima
  um painel de gestão simples, extraído de um painel real de um cliente (sem nomes, marca nem dados desse cliente). É um
  serviço a vender, não só uma demo (produtos "Painel de Gestão" / "Automação de Processos" do preçário).
- `servicos/controlo/` - plataforma interna para criar, suspender e apagar utilizadores do Cockpit e do CPCV de cada cliente.
  **Corre só em localhost, nunca se publica.** A lista de clientes e as chaves ficam fora do git.
- `servicos/torre/` - **Torre**, painel de gestão interno dos sócios (contas, movimentos, faturas, tesouraria). Publicada.
- `infra/acelabs-api/` - função de contacto do site (deploy por CLI).
- `business-center/` - pasta local no `.gitignore`; nunca vai para o GitHub (repositório público).

## Segredos e dados sensíveis

O repositório é **público**. Nunca vão para o git: chaves (`.env*`, `.vercel/`, keystores, `google-services.json`), as minutas
reais de `servicos/cpcv-engine/minutas/` (nomes, NIFs e moradas de pessoas reais) e o conteúdo de `business-center/`. Chaves e
passwords também nunca vão para o chat. Nunca remover estas entradas dos `.gitignore`. Mapa de onde estão os segredos locais:
`business-center/seguranca/mapa-segredos-locais.md`.

## Arquitetura e deploy

`site/` não tem build step nem package.json: `site/index.html` é um ficheiro único auto-contido (HTML + CSS + JS inline), sem
dependências externas além do Google Fonts. Não há build/lint/test: editar o HTML e verificar no browser. `site/vercel.json` tem
os cabeçalhos de segurança e a CSP: ao acrescentar um serviço externo ao site, permiti-lo lá.

As aplicações em `servicos/` são projetos Next.js normais (`npm run dev` / `npm run build` / `npm run lint`).

Os HTML de `docs/` seguem o mesmo padrão de ficheiro único e a mesma identidade visual. Os `.pdf` são exports manuais desses
HTML: ao editar um `.html`, avisar que o `.pdf` correspondente ficou desatualizado.

**O que um push para `main` põe no ar:**

| Projeto | Publicação |
|---|---|
| `site/` (Vercel `ace-labs`, conta do Miguel, domínio acelabs.pt) | automática a cada push |
| `servicos/cpcv-engine` (Vercel `cpcv-engine`, equipa `acelabs1`) | automática a cada push |
| `servicos/cockpit-app` e `servicos/torre` (equipa `acelabs1`) | **não**: só por CLI, ver `servicos/cockpit-app/CLAUDE.md` |
| `infra/acelabs-api` | **não**: só por CLI |

Contas, projetos, DNS, email (Resend), variáveis de ambiente e incidentes: `docs/infraestrutura.md` (atualizar quando algo
mudar). O formulário de contacto do site usa `/api/contacto` com recurso a `acelabs-api`: ao mudar `site/api/contacto.js`,
repetir o deploy do `acelabs-api`.

## Backend / dados

Supabase em todos os serviços. **Modelo de dados (decisão do Pedro, 2026-10-30):** o **CPCV** tem um projeto Supabase por
cliente (guarda documentos de identificação), nunca reutilizado entre clientes; o schema e as migrações estão explicados em
`servicos/cpcv-engine/CLAUDE.md`. O **Cockpit** corre num só projeto Supabase partilhado, com os clientes separados por
`empresa_id` (regras em `servicos/cockpit-app/CLAUDE.md`). A Torre tem um Supabase próprio.

## Fluxo de git

Repositório: **github.com/acelabs-pt/acelabs** (o antigo `pedroroque98/acelabs` fica como remote `pedro-pessoal` na cópia do
Pedro e já não recebe pushes). Partilhado entre o Pedro e o Miguel, cada um com o seu Claude Code e a sua cópia local, em
sincronização assíncrona.

- Antes de mexer: `git pull`. Antes do push: `git pull --rebase`. Nunca force-push.
- Commit e push só com confirmação explícita do utilizador antes de cada execução (ver acima o que um push publica).
- Não retirar funcionalidade que o outro fez sem combinar primeiro.

## Browser

- Abrir páginas com login (Supabase, Vercel, GitHub, Google, Apple...) eu próprio, no Brave normal do Pedro, sem lhe pedir que o
  faça. Para automatizar, usar a skill **`brave-automacao`**. Nunca fechar o Brave sem confirmar, e nunca carregar em pagamentos,
  planos pagos, eliminações nem envios sem confirmação do Pedro.
- Para testar páginas, usar a skill **`browser-check`** (script Playwright descartável). Nunca configurar um MCP de browser
  (`.mcp.json` com playwright/chrome-devtools), nunca `page.content()` nem árvores de acessibilidade no contexto.

## Conteúdo do site

- "Como trabalhamos": Diagnóstico Estratégico -> Mapeamento de Oportunidades -> Desenho da Solução -> Implementação ->
  Acompanhamento de Arranque (4 semanas).
- **Decisões do Pedro (2026-10-15):**
  - Reunião inicial de 30 minutos gratuita; o reembolso de 12 meses é gancho de captação e pode aparecer.
  - Cockpit e Painel de Gestão: já não são "em breve" (estão em desenvolvimento).
  - Não mostrar pessoas (nomes/fotos) por agora; localização só "Braga"; sem WhatsApp por agora.
  - Pode dizer-se "testado em agências do Minho, com resultados reais", sem números nem nomes.
  - Faturas entram por upload ou por agente que as vai buscar ao email; a yield é calculada como o utilizador quiser;
    oferecemos onboarding.
  - RGPD: ainda sem resposta, não escrever afirmações sobre dados/RGPD no site.
- **O que o site pode anunciar (2026-10-14):** só o que existe ou está em construção - CPCV com IA, Cockpit, Painel de Gestão
  (investidores e gestores de património) e serviço à medida. Lead Engine e Compliance Pack **não existem**: não voltar a
  escrevê-los.
- Números de tempo ou de poupança só como **estimativa máxima**, sempre com "até" (ex. "até 3 horas por semana") e com a nota
  "estimativa para uma equipa pequena; depende do volume". Nunca tempos fixos nem ganhos garantidos (ex. "CPCV em 4 minutos").

## Preçário oficial (uso interno, não inventar outros valores)

**Os preços não vão para o site (decisão do Pedro, 2026-10-15):** valores só na reunião ou no pacote de serviços enviado. O site
pode dizer que o valor é apresentado na reunião de diagnóstico.

- Diagnóstico (1 semana, pago, creditado no build): 900-1.500 EUR
- Painel de Gestão: 4.500-8.000 EUR + 500-900 EUR/mês
- Automação de Processos: 3.000-7.000 EUR + 300-600 EUR/mês
- Formação & Estratégia AI: 1.200-4.000 EUR + 400-800 EUR/mês
- Garantia: reembolso se insatisfeito ao fim de 12 meses

## Estilo

- Nunca usar travessão (—) em textos deste projeto; usar hífen (-). Em ficheiros escritos por outra pessoa, sinalizar em vez
  de reescrever sem avisar.
- Português de Portugal com acentos e cedilhas sempre ("não", "ação", "imóveis"). Reler o texto final à procura de acentos em
  falta antes de dar como terminado: já saiu um documento inteiro sem nenhum acento.

## Identidade visual (fonte da verdade: site/index.html)

- Cores: fundo claro #ffffff / #f5f5f7, bege quente #EDEBE5, tinta #1d1d1f, texto secundário #6e6e73, azul de marca #0071e3
  (escuro #0059b3), secções escuras #0a1620, verde #1fae5a, âmbar #ff9f0a (par suave: fundo #fff4e5, texto #9a5b00).
- Tipografia, para tudo (corpo e títulos): `-apple-system, BlinkMacSystemFont, 'SF Pro Text'/'SF Pro Display', 'Inter',
  'Segoe UI', Roboto, sans-serif`. Mostra SF Pro em Mac/iPhone/iPad e cai para Inter (Google Fonts) nos outros. Não incorporar
  ficheiros do SF Pro (a licença da Apple não o permite).
- **Nunca usar fonte serifada** (Source Serif 4, Georgia, Garamond ou semelhante) em parte nenhuma: o Pedro pediu para a remover
  (2026-10-11).
- Qualquer documento ou página nova da marca usa estas cores e fontes.

## Skills de design

Em `.claude/skills/` (partilhadas com o Miguel): `frontend-design` (páginas ou secções novas), `redesign-existing-projects`
(melhorar o que existe sem partir), `design-taste-frontend` (direção visual). Plugins pessoais: `pbakaus/impeccable` e
`nextlevelbuilder/ui-ux-pro-max-skill`.

**As skills sugerem coisas que a marca proíbe** (fontes com serifa, paletas novas, roxos/gradientes, eyebrows em maiúsculas
espaçadas): perdem sempre para "Identidade visual" e "Estilo". Usá-las para estrutura, ritmo, estados e acessibilidade.
