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
//        COCKPIT_URL      https://cockpit.acelabs.pt/api/mercado/recolher
//        MERCADO_SEGREDO  o mesmo valor que está na Vercel (nunca no repositório)
//        AVISAR_PARA      (opcional) quem recebe o aviso de zonas sem alertas; por omissão pedro@acelabs.pt
//   3. Escolher a função instalar() e carregar em Executar (pede autorização ao Gmail uma vez).
//
// Zonas sem alertas: uma vez por hora pergunta ao Cockpit onde há compradores a procurar sem chegar nenhum alerta há
// 14 dias e manda um email a AVISAR_PARA com a pesquisa que falta guardar. Cada zona é lembrada no máximo uma vez
// por semana, enquanto continuar sem alertas.
//
// Se o Cockpit estiver em baixo ou o segredo estiver errado, não avança: os emails ficam para a volta seguinte,
// nenhum se perde; à 3.ª volta seguida a falhar manda um email a AVISAR_PARA (e depois um por dia, se continuar).
// Um email com um problema só dele (remetente desconhecido, vazio, grande demais) é posto de parte e a fila segue. Emails em que não se encontrou nenhum anúncio ficam com a etiqueta "Cockpit/sem anúncios",
// para se ver o que mudou no formato; os que foram lidos ficam com "Cockpit/lido". Os lidos vão para o lixo ao fim
// de DIAS_GUARDAR dias (o Gmail apaga o lixo 30 dias depois), para a caixa não encher.

var REMETENTES = ["idealista.pt", "idealista.com", "casafari.com", "imovirtual.com", "supercasa.pt", "casa.sapo.pt", "olx.pt", "custojusto.pt"];
var DIAS_INICIAIS = 30; // na primeira volta, vai buscar os alertas destes últimos dias
var DIAS_GUARDAR = 30; // os alertas já lidos pelo Cockpit vão para o lixo depois destes dias
var AVISAR_PARA = "pedro@acelabs.pt";
var HORAS_ENTRE_VERIFICACOES = 1;
var DIAS_ENTRE_LEMBRETES = 7;
var FALHAS_PARA_AVISAR = 3; // voltas seguidas a falhar (Cockpit em baixo, segredo errado) até avisar AVISAR_PARA por email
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

    var falhou = false;
    for (var i = 0; i < mensagens.length; i++) {
      var m = mensagens[i];
      var r;
      try {
        r = UrlFetchApp.fetch(url, {
          method: "post",
          contentType: "application/json",
          headers: { Authorization: "Bearer " + segredo },
          payload: JSON.stringify({ html: m.getBody(), de: m.getFrom(), assunto: m.getSubject() }),
          muteHttpExceptions: true,
          followRedirects: false,
        });
      } catch (e) {
        falhou = registarFalha(props, "o Cockpit não respondeu (" + e + ")");
        break;
      }
      var codigo = r.getResponseCode();
      if (codigo === 200) {
        var resposta = JSON.parse(r.getContentText());
        console.log(m.getSubject() + " -> " + JSON.stringify(resposta));
        m.getThread().addLabel(etiqueta(resposta.lidos ? ETIQUETA_LIDO : ETIQUETA_SEM_ANUNCIOS));
      } else if (codigo >= 400 && codigo < 500 && codigo !== 401 && codigo !== 408 && codigo !== 429) {
        // problema deste email (remetente desconhecido, vazio, grande demais): marca e segue, não pára a fila
        console.warn("Email posto de parte (" + codigo + "): " + m.getSubject());
        m.getThread().addLabel(etiqueta(ETIQUETA_SEM_ANUNCIOS));
      } else {
        // Cockpit em baixo ou segredo errado: tenta outra vez na próxima volta, a partir deste email (nenhum se perde)
        falhou = registarFalha(props, "o Cockpit respondeu " + codigo + ": " + r.getContentText().slice(0, 200));
        break;
      }
      props.setProperty("ULTIMO", String(m.getDate().getTime()));
      props.deleteProperty("FALHAS");
    }

    // Limpeza: as mensagens já lidas e antigas vão para o lixo, uma a uma ("Cockpit/lido" pesquisa-se como cockpit-lido).
    // Uma a uma, e não a conversa inteira: um alerta novo que caia na mesma conversa fica onde está.
    var limite = Date.now() - DIAS_GUARDAR * 864e5;
    GmailApp.search("label:cockpit-lido older_than:" + DIAS_GUARDAR + "d", 0, 100).forEach(function (conversa) {
      conversa.getMessages().forEach(function (msg) {
        if (msg.getDate().getTime() < limite && !msg.isInTrash()) msg.moveToTrash();
      });
    });

    if (!falhou) verificarZonas(props, url, segredo);
  } finally {
    lock.releaseLock();
  }
}

/** Avisa por email as zonas com compradores a procurar e sem alertas (no máximo uma vez por hora; cada zona uma vez por semana). */
function verificarZonas(props, url, segredo) {
  var agora = Date.now();
  if (agora - Number(props.getProperty("ZONAS_VERIFICADAS") || 0) < HORAS_ENTRE_VERIFICACOES * 36e5) return;
  var r;
  try {
    r = UrlFetchApp.fetch(url.replace(/\/recolher$/, "/zonas"), {
      method: "post",
      headers: { Authorization: "Bearer " + segredo },
      muteHttpExceptions: true,
      followRedirects: false,
    });
  } catch (e) {
    registarFalha(props, "zonas: o Cockpit não respondeu (" + e + ")");
    return;
  }
  if (r.getResponseCode() !== 200) {
    registarFalha(props, "zonas: o Cockpit respondeu " + r.getResponseCode() + ": " + r.getContentText().slice(0, 200));
    return;
  }
  props.deleteProperty("FALHAS");
  props.setProperty("ZONAS_VERIFICADAS", String(agora));
  var avisadas = JSON.parse(props.getProperty("ZONAS_AVISADAS") || "{}");
  var porAvisar = JSON.parse(r.getContentText()).zonas.filter(function (z) {
    return agora - (avisadas[chaveZona(z)] || 0) > DIAS_ENTRE_LEMBRETES * 864e5;
  });
  if (!porAvisar.length) return;

  var conta = Session.getEffectiveUser().getEmail();
  var linhas = porAvisar.map(function (z) {
    var nome = z.concelho ? z.concelho + " (distrito de " + z.distrito + ")" : "distrito de " + z.distrito + ", inteiro";
    var quem = z.compradores + (z.compradores === 1 ? " comprador" : " compradores") + (z.empresas > 1 ? " de " + z.empresas + " agências" : "");
    var link = "https://www.idealista.pt/comprar-casas/" + paraLink(z.concelho || z.distrito + "-distrito") + "/";
    return "- " + nome + ": " + quem + "\n  " + link;
  });
  var corpo =
    "Há compradores no Cockpit a procurar em zonas de onde não chega nenhum alerta dos portais há 14 dias:\n\n" +
    linhas.join("\n\n") +
    "\n\nPara os Imóveis do mercado funcionarem nestas zonas, entra no idealista com a conta " + conta +
    ", abre a pesquisa (o link acima, ou procura pelo nome se não abrir a zona certa), deixa só \"comprar\" e carrega em" +
    " \"Guardar pesquisa\" com alertas por email.\n\nCada zona volta a ser lembrada daqui a " + DIAS_ENTRE_LEMBRETES +
    " dias se continuar sem alertas.\n\nRotina do Gmail do Cockpit (" + conta + ")";
  var assunto = "Cockpit: " + porAvisar.length + (porAvisar.length === 1 ? " zona precisa" : " zonas precisam") + " de uma pesquisa guardada";
  MailApp.sendEmail(props.getProperty("AVISAR_PARA") || AVISAR_PARA, assunto, corpo);
  porAvisar.forEach(function (z) { avisadas[chaveZona(z)] = agora; });
  props.setProperty("ZONAS_AVISADAS", JSON.stringify(avisadas));
}

function chaveZona(z) {
  return z.distrito + "|" + (z.concelho || "");
}

function paraLink(nome) {
  return nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Conta as voltas seguidas a falhar; à 3.ª (e depois uma vez por dia, se continuar) manda um email a AVISAR_PARA.
 * Um sucesso põe a conta a zero. Devolve true, para quem chama saber que esta volta falhou.
 */
function registarFalha(props, motivo) {
  console.warn(motivo);
  var falhas = Number(props.getProperty("FALHAS") || 0) + 1;
  props.setProperty("FALHAS", String(falhas));
  if (falhas === FALHAS_PARA_AVISAR || (falhas > FALHAS_PARA_AVISAR && falhas % 96 === 0)) {
    MailApp.sendEmail(
      props.getProperty("AVISAR_PARA") || AVISAR_PARA,
      "Cockpit: a rotina dos alertas está a falhar",
      "A rotina do Gmail (" + Session.getEffectiveUser().getEmail() + ") falhou " + falhas + " vezes seguidas a falar com o Cockpit.\n\n" +
        "Último erro: " + motivo + "\n\n" +
        "Os alertas não se perdem: ficam no Gmail e seguem quando o Cockpit voltar a responder. Se o erro for 401, o segredo " +
        "da rotina não é o da Vercel (docs/infraestrutura.md, \"Rotação de chaves\")."
    );
  }
  return true;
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
