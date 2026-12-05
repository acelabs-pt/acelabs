# Organização do consultor imobiliário - arquitetura v0

Rascunho inicial, 05/10/2026. Autor: Miguel (arquitetura/comercial). Construção: Pedro Roque.
Tudo o que está marcado como **[suposição]** ainda precisa de ser validado com consultores reais.

## 1. O problema

Um consultor imobiliário gere ao mesmo tempo dezenas de proprietários, compradores, visitas e
processos, normalmente espalhados entre o telemóvel, o WhatsApp, cadernos, Excel e o CRM da marca.
O CRM da marca (Remax, KW, ERA, Century 21, etc.) está pensado para a agência controlar o
consultor, não para o consultor organizar o seu dia. O resultado: follow-ups esquecidos,
angariações que expiram sem renovação e compradores que deixam de ser contactados.

**Proposta de valor numa frase:** abrir a app de manhã e saber exatamente quem contactar hoje, e
nunca deixar cair um follow-up.

## 2. Princípios de produto

1. **Independente de marca.** Funciona para qualquer consultor, de qualquer rede ou independente.
   Não depende de integrações com os CRMs das marcas para funcionar (importação por CSV/contactos
   do telemóvel no arranque).
2. **Telemóvel primeiro.** O consultor passa o dia na rua. Tudo o que é frequente (registar uma
   chamada, marcar follow-up, ver a agenda) tem de se fazer com uma mão, em menos de 10 segundos.
3. **O sistema lembra, o consultor executa.** Cada contacto ativo tem sempre um "próximo passo"
   com data. Contacto sem próximo passo é um alerta.
4. **Os dados são do consultor.** Exportação completa a qualquer momento. Argumento comercial
   forte: quando muda de marca, leva a sua carteira consigo (respeitando o RGPD).
5. **IA onde poupa tempo real**, não como enfeite: notas de voz, rascunhos de mensagens, resumos.

## 3. O dia a dia do consultor (fluxos a cobrir)

| Momento | O que faz hoje | O que a app faz |
|---|---|---|
| Manhã | Revê agenda, tenta lembrar-se de quem ligar | Ecrã **"O meu dia"**: follow-ups de hoje e em atraso, visitas, contratos a expirar |
| Prospeção | Liga a particulares, porta-a-porta, referências | Registo rápido de lead de proprietário com origem |
| Angariação | Visita de avaliação, proposta, contrato de mediação | Pipeline de angariações por fases, com data de fim do contrato |
| Imóvel ativo | Reporta ao proprietário (muitas vezes não reporta) | Lembrete de report periódico + rascunho do report gerado por IA |
| Compradores | Guarda procuras de cabeça ou no WhatsApp | Ficha de procura (zona, tipologia, preço) e cruzamento com imóveis |
| Visitas | Agenda e esquece o feedback | Visita agendada -> pedido de feedback -> follow-up automático |
| Negócio | Proposta, CPCV, escritura | Pipeline de negócio, ligação ao produto **CPCV com IA** |
| Pós-venda | Raramente volta a contactar | Lembretes de aniversário de escritura, pedido de referências |

## 4. Módulos

### MVP (fase 1) - o mínimo para um consultor usar todos os dias

- **Contactos** - ficha única por pessoa, com papéis múltiplos (proprietário, comprador,
  investidor, parceiro). Histórico de interações numa linha temporal.
- **Imóveis / Angariações** - pipeline: Lead de proprietário -> Avaliação marcada -> Proposta de
  angariação -> Contrato de mediação assinado -> Ativo -> Reservado -> Vendido (+ Perdido/Expirado).
- **Tarefas e follow-ups** - cada tarefa ligada a um contacto e/ou imóvel, com data.
- **Visitas** - agendar, registar feedback do comprador.
- **O meu dia** - ecrã inicial com tudo o que é para hoje.
- **Registo rápido** - botão sempre visível: "liguei a X", "nota", "follow-up daqui a N dias".

### Fase 2 - o que diferencia

- **Procuras e cruzamento** - compradores com critérios; aviso quando entra um imóvel compatível.
- **Cadências automáticas** - sequências de follow-up predefinidas (ex.: comprador após visita:
  dia 1, dia 3, dia 7). O consultor escolhe a cadência, o sistema cria as tarefas.
- **IA** - nota de voz -> transcrição -> atualiza ficha e cria tarefa; rascunho de mensagem
  WhatsApp/email; report semanal ao proprietário.
- **Integrações** - Google Calendar, abrir WhatsApp/chamada diretamente da ficha (links, sem API).
- **Objetivos pessoais** - angariações, visitas e faturação do mês face ao objetivo definido.

### Fase 3 - escala

- **Equipas e agências** - um team leader vê o pipeline da equipa (abre a venda B2B à agência).
- **Ligação ao CPCV com IA** - negócio em fase "Reservado" -> "Gerar CPCV" com partes e imóvel já
  preenchidos.
- **Importação dos CRMs das marcas**, se houver forma de exportar desses sistemas.

## 5. Modelo de dados (rascunho)

Todas as tabelas têm `owner_id` (o consultor) e `org_id` opcional (para a fase 3). O acesso é
controlado por RLS no Supabase: cada consultor só vê o que é seu.

| Tabela | Para que serve | Campos principais |
|---|---|---|
| `profiles` | Consultor | nome, marca (texto livre), zona de atuação, objetivos |
| `organizations` | Equipa/agência (fase 3) | nome, plano |
| `contacts` | Pessoas | nome, telemóvel, email, papéis[], origem, consentimento RGPD, data consentimento |
| `properties` | Imóveis | morada, freguesia, concelho, tipologia, área, preço pedido, proprietário (contact_id) |
| `listings` | Angariações | property_id, fase, tipo de contrato (exclusivo/não), início e fim do contrato, comissão % |
| `buyer_requests` | Procuras | contact_id, zonas[], tipologias[], preço mín/máx, estado |
| `deals` | Negócios | listing_id, comprador (contact_id), fase (proposta/CPCV/escritura), valor, comissão |
| `visits` | Visitas | listing_id, comprador, data/hora, feedback, interesse (1-5) |
| `activities` | Linha temporal | tipo (chamada, mensagem, reunião, nota), contact_id, listing_id, texto, data |
| `tasks` | Follow-ups | título, data, contact_id, listing_id, estado, origem (manual/cadência/IA) |
| `cadences` / `cadence_steps` | Sequências (fase 2) | nome, passos com dias de intervalo e texto sugerido |
| `attachments` | Ficheiros | ligado a qualquer entidade, guardado no Supabase Storage |

Nota: a separação `properties` / `listings` permite que o mesmo imóvel volte a ser angariado mais
tarde sem perder histórico. `contacts` é partilhado entre todos os módulos (um proprietário pode
ser também comprador noutro negócio).

## 6. Arquitetura técnica

```
 Telemóvel / computador (PWA instalável)
            |
      Next.js (Vercel)  ---- rotas API / server actions
            |
      Supabase (região UE)
        - Postgres + RLS por consultor
        - Auth (email + link mágico / Google)
        - Storage (documentos, fotos)
        - Cron + Edge Functions (resumo diário, alertas, cadências)
            |
      Serviços externos
        - Claude API (notas de voz, rascunhos, resumos)
        - Transcrição de áudio
        - Email transacional + notificações push
        - Google Calendar (fase 2)
```

**Decisões e porquê:**

- **Mesma stack do `painel-gestao-base` (Next.js + Supabase)** - o Pedro já a domina e o CPCV
  está construído nela, o que facilita a ligação na fase 3.
- **PWA em vez de app nativa no arranque** - um só código para iPhone, Android e computador,
  sem esperar pela aprovação das lojas. App nativa só se as notificações ou o uso offline o
  exigirem.
- **Diferenças face ao `painel-gestao-base`**, que foi pensado para um cliente só:
  - Autenticação real por utilizador (Supabase Auth), não a password única por cookie.
  - Um único projeto Supabase partilhado por todos os consultores (multi-cliente com RLS), em
    vez de um Supabase por cliente.
  - O padrão "ler tudo de uma vez e filtrar no cliente" deixa de servir quando um consultor tiver
    milhares de contactos; usar paginação e pesquisa do lado do servidor nas listas grandes.
- **Trabalho em segundo plano** - pg_cron do Supabase corre de madrugada: gera as tarefas das
  cadências, marca angariações a expirar (ex.: 30 dias antes do fim do contrato) e envia o resumo
  "O meu dia".

## 7. RGPD (obrigatório desde o dia 1)

O consultor guarda dados pessoais de terceiros. A Ace Labs passa a ser **subcontratante** do
consultor nos termos do RGPD.

- Dados alojados na UE (região do Supabase e dos serviços de IA a confirmar).
- Registo de consentimento e base legal por contacto.
- Apagar e exportar os dados de um contacto a pedido.
- Contrato de subcontratação (DPA) com cada cliente.
- Não enviar dados de contactos para modelos de IA sem o consultor saber (indicar quando a IA é
  usada).

**[suposição]** Recomendo validar estes pontos com um jurista antes de abrir a clientes pagantes.

## 8. Decisões em aberto (Miguel)

1. **Quem paga?** O consultor individualmente (B2C, cartão de crédito, autosserviço) ou a agência
   para a equipa (B2B, venda direta)? Muda o onboarding, a faturação e a fase 3 passa a ser fase 1
   no segundo caso.
2. **Preço.** Ainda não definido no preçário oficial.
3. **Nome do produto.**
4. **Consultores para validar.** Recomendo 5 a 10 entrevistas (Remax We Go / Remax Go são um ponto
   de partida natural) antes de fechar o MVP, para confirmar o pipeline de angariação e os
   follow-ups mais esquecidos.
5. **Âmbito do MVP.** A lista da secção 4 é uma proposta; cortar mais é melhor do que acrescentar.

## 9. Próximos passos sugeridos

1. Miguel: entrevistas a consultores e decisão sobre o ponto 8.1.
2. Miguel + Pedro: fechar fases do pipeline de angariação e campos mínimos de cada ficha.
3. Pedro: esquema SQL do MVP com RLS, a partir da secção 5.
4. Protótipo clicável do ecrã "O meu dia" e do registo rápido, para testar com consultores antes
   de construir o resto.
