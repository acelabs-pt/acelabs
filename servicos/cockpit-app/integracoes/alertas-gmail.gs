// Cockpit - imóveis do mercado: alertas dos portais recebidos por email.
//
// Corre como Google Apps Script (script.google.com) na conta Gmail que recebe os alertas (idealista, CASAFARI,
// Imovirtual, SUPERCASA, Casa Sapo). De 15 em 15 minutos envia cada email de alerta novo para /api/mercado/recolher
// do Cockpit, que lê os anúncios, os junta à base partilhada e cria as sugestões para os compradores.
// Não guarda passwords nem chaves do Gmail: corre dentro da própria conta Google.
//
// Instalar:
//   1. Novo projeto em script.google.com (com a conta que recebe os alertas) e colar este ficheiro.
//   2. Definições do projeto > Propriedades do script:
//        COCKPIT_URL      https://cockpit-gamma-one.vercel.app/api/mercado/recolher
//        MERCADO_SEGREDO  o mesmo valor que está na Vercel (nunca no repositório)
//   3. Escolher a função instalar() e carregar em Executar (pede autorização ao Gmail uma vez).
//
// Se o Cockpit estiver em baixo ou o segredo estiver errado, não avança: os emails ficam para a volta seguinte,
// nenhum se perde. Emails em que não se encontrou nenhum anúncio ficam com a etiqueta "Cockpit/sem anúncios",
// para se ver o que mudou no formato; os que foram lidos ficam com "Cockpit/lido".

var REMETENTES = ["idealista.pt", "idealista.com", "casafari.com", "imovirtual.com", "supercasa.pt", "casa.sapo.pt", "olx.pt", "custojusto.pt"];
var DIAS_INICIAIS = 30; // na primeira volta, vai buscar os alertas destes últimos dias
var ETIQUETA_LIDO = "Cockpit/lido";
var ETIQUETA_SEM_ANUNCIOS = "Cockpit/sem anúncios";

function recolher() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty("COCKPIT_URL");
  var segredo = props.getProperty("MERCADO_SEGREDO");
  if (!url || !segredo) throw new Error("Faltam COCKPIT_URL e MERCADO_SEGREDO nas propriedades do script.");

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // outra volta ainda a correr
  try {
    var ultimo = Number(props.getProperty("ULTIMO") || Date.now() - DIAS_INICIAIS * 864e5);
    // after: é ao segundo e por conversa; uma hora de margem e o filtro por data de cada mensagem acertam o resto
    var pesquisa = "from:(" + REMETENTES.join(" OR ") + ") after:" + Math.floor(ultimo / 1000 - 3600);
    var mensagens = [];
    GmailApp.search(pesquisa, 0, 100).forEach(function (conversa) {
      conversa.getMessages().forEach(function (m) {
        if (m.getDate().getTime() > ultimo) mensagens.push(m);
      });
    });
    mensagens.sort(function (a, b) { return a.getDate().getTime() - b.getDate().getTime(); });

    for (var i = 0; i < mensagens.length; i++) {
      var m = mensagens[i];
      var r = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        headers: { Authorization: "Bearer " + segredo },
        payload: JSON.stringify({ html: m.getBody(), de: m.getFrom(), assunto: m.getSubject() }),
        muteHttpExceptions: true,
        followRedirects: false,
      });
      var codigo = r.getResponseCode();
      if (codigo === 422) {
        // remetente que o Cockpit ainda não conhece: marca e segue (não pára a fila)
        m.getThread().addLabel(etiqueta(ETIQUETA_SEM_ANUNCIOS));
      } else if (codigo !== 200) {
        console.warn("Cockpit respondeu " + codigo + ": " + r.getContentText().slice(0, 200));
        break; // tenta outra vez na próxima volta, a partir deste email
      } else {
        var resposta = JSON.parse(r.getContentText());
        console.log(m.getSubject() + " -> " + JSON.stringify(resposta));
        m.getThread().addLabel(etiqueta(resposta.lidos ? ETIQUETA_LIDO : ETIQUETA_SEM_ANUNCIOS));
      }
      props.setProperty("ULTIMO", String(m.getDate().getTime()));
    }
  } finally {
    lock.releaseLock();
  }
}

/** Corre uma vez: põe recolher() a correr de 15 em 15 minutos e faz já a primeira volta. */
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "recolher") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("recolher").timeBased().everyMinutes(15).create();
  recolher();
}

/** Para voltar a ler tudo desde o início (por exemplo depois de mudar a leitura no Cockpit). */
function recomecar() {
  PropertiesService.getScriptProperties().deleteProperty("ULTIMO");
}

function etiqueta(nome) {
  return GmailApp.getUserLabelByName(nome) || GmailApp.createLabel(nome);
}
