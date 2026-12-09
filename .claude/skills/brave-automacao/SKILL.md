---
name: brave-automacao
description: Usar sempre que for preciso abrir ou automatizar uma página com login nas contas do Pedro (Supabase, Vercel, Resend, GitHub, Google/Firebase/Play, Apple, etc.) - criar chaves, gerar tokens, renomear projetos, correr SQL na consola. Abre no Brave normal do Pedro, que já tem as sessões, e diz como o controlar por CDP sem perder separadores nem segredos.
---

# Abrir e automatizar páginas no Brave do Pedro

Instrução do Pedro (2026-10-30): quando for preciso abrir uma página, abrir eu, sem pedir ao Pedro que o faça, e fazer sozinho
tudo o que der antes e depois ("sem stress").

## Só abrir uma página

- **Preferir o Brave normal do Pedro**, que está sempre aberto, com as sessões dele já iniciadas. Abrir com
  `"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" <url>` (sem `--user-data-dir` nem porta de depuração:
  assim abre um separador na janela que ele já tem). Se o Brave não existir, usar o browser por omissão.
- Antes de abrir, deixar o trabalho preparado: o SQL juntado e copiado para a área de transferência (`Set-Clipboard`), o ficheiro
  aberto no VS Code, o URL direto da página certa (por exemplo `https://supabase.com/dashboard/project/<ref>/sql/new`). Depois
  dizer em poucas linhas o que ele tem de fazer lá (colar, carregar em Run).

## Automatizar (decisão do Pedro, 2026-11-08)

Um perfil temporário NÃO serve: o Google recusa o login nesses perfis ("este browser pode não ser seguro"), por isso
Firebase/Google Play/Google Cloud ficam inacessíveis. Usar o perfil real, que já tem as sessões:

1. Confirmar SEMPRE com o Pedro antes de fechar o Brave (perde os separadores abertos; as sessões ficam).
2. `taskkill //F //IM brave.exe` e relançar com
   `brave.exe --remote-debugging-port=9222 --user-data-dir="C:\Users\pedro\AppData\Local\BraveSoftware\Brave-Browser\User Data"`.
3. Ligar com `chromium.connectOverCDP('http://localhost:9222')` (Playwright de `servicos/cpcv-engine/node_modules`; o script
   tem de estar dentro dessa pasta para o `import` resolver) e terminar cada script com `process.exit(0)` (sem isso fica pendurado).
   Nunca `browser.close()` (fecharia o Brave do Pedro).

## Regras

- **Screenshots: ler e apagar logo a seguir** (`rm -f` do ficheiro), nunca deixar acumular no scratchpad. Um screenshot que mostre
  um segredo (token, chave) apaga-se antes de qualquer outro passo. Capturar segredos com `inputValue()` direto para ficheiro, nunca
  imprimir no terminal.
- **Eliminar coisas pela interface (tokens, linhas de listas): confirmar o nome no diálogo antes de carregar em "Delete".** Em
  2026-11-08 um seletor por linha abriu duas vezes o menu do token errado (`acelabs-cli-permanente`, o que está em uso) porque a
  lista se reordenou; só não se perdeu por se ter tirado screenshot do diálogo de confirmação. Se não der para ter a certeza,
  deixar a eliminação para o Pedro fazer à mão.
- Nunca carregar em pagamentos, planos pagos ("Upgrade"), eliminações nem envios sem confirmação do Pedro. Chaves e passwords
  nunca vão para o chat nem para o repositório: gravam-se direto em ficheiros fora do git (`.env.*`).
