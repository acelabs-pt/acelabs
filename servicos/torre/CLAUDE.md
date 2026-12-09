# CLAUDE.md - Torre

Complementa o `CLAUDE.md` da raiz (regras de marca, estilo e git valem aqui). Documentação completa em `LEIAME.md`.

**Torre** é o painel de gestão interno dos sócios (o "ERP" da Ace Labs): contas, movimentos, extratos, débitos diretos, quem
pagou o quê e quanto a empresa deve a cada sócio.

- **Publicada** em `https://acelabs-torre.vercel.app` (Vercel `torre`, equipa `acelabs1`), por CLI, pelo Pedro ou pelo Miguel com
  o token: ver "Publicar" em `servicos/cockpit-app/CLAUDE.md`. O Git está desligado da Vercel.
- Supabase próprio `acelabs-torre` (`umsfewmuqqdfgffgksbg`), numa organização grátis à parte.
- Login por nome e PIN de 6 algarismos, sem 2FA (decisão do Pedro, 2026-11-06).
- A `service_role` nunca vai para a Vercel: fica só no `.env.local` do Pedro.
- Fases 2 e 3 publicadas a 2026-11-06: faturas lidas pelo QR da AT e por IA, ligadas aos movimentos; pesquisa Ctrl K;
  resultados e IVA; tesouraria com previsão e autonomia; clientes, fornecedores e contratos com MRR. O aspeto segue o do Cockpit.
- Comercial (simplificado a 2026-11-29): só um simulador da subscrição mensal por número de consultores, com fee de construção.
- Fases seguintes: painéis do Cockpit e do CPCV, faturas por email.
