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
var MAXIMO_CONVERSAS = 500; // o que se vai buscar ao Gmail por volta, 100 de cada vez
var MINUTOS_POR_VOLTA = 4; // o Google corta aos 6 minutos: o que faltar fica para a volta seguinte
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
    var comecou = Date.now();
    // Todas as conversas, não só as 100 mais recentes: depois de uma paragem as mais antigas ficavam por ler.
    for (var inicio = 0; inicio < MAXIMO_CONVERSAS; inicio += 100) {
      var conversas = GmailApp.search(pesquisa, inicio, 100);
      conversas.forEach(function (conversa) {
        conversa.getMessages().forEach(function (m) {
          if (m.getDate().getTime() > ultimo && eDePortal(m.getFrom())) mensagens.push(m);
        });
      });
      if (conversas.length < 100) break;
    }
    mensagens.sort(function (a, b) { return a.getDate().getTime() - b.getDate().getTime(); });

    var falhou = false;
    for (var i = 0; i < mensagens.length; i++) {
      if (Date.now() - comecou > MINUTOS_POR_VOLTA * 60e3) break; // vão do mais antigo para o mais novo: o resto segue depois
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
  var dados = JSON.parse(r.getContentText());
  avisarPortaisParados(props, dados.portais_parados, agora);
  var avisadas = JSON.parse(props.getProperty("ZONAS_AVISADAS") || "{}");
  var porAvisar = dados.zonas.filter(function (z) {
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
    " \"Guardar pesquisa\" com alertas por email imediatos. Se já a guardaste, vê se os alertas estão no spam dessa conta." +
    "\n\nCada zona volta a ser lembrada daqui a " + DIAS_ENTRE_LEMBRETES + " dias se continuar sem alertas.\n\nRotina do Gmail do Cockpit (" + conta + ")";
  var assunto = "Cockpit: " + porAvisar.length + (porAvisar.length === 1 ? " zona precisa" : " zonas precisam") + " de uma pesquisa guardada";
  MailApp.sendEmail(props.getProperty("AVISAR_PARA") || AVISAR_PARA, assunto, corpo);
  porAvisar.forEach(function (z) { avisadas[chaveZona(z)] = agora; });
  props.setProperty("ZONAS_AVISADAS", JSON.stringify(avisadas));
}

/**
 * Portais que mandavam alertas e se calaram há mais de 36 horas (o Cockpit calcula, rota /zonas). Um email por portal,
 * no máximo um por dia. Sem a lista (Cockpit ainda sem migration_particulares.sql), não faz nada.
 */
function avisarPortaisParados(props, parados, agora) {
  if (!parados || !parados.length) return;
  var avisados = JSON.parse(props.getProperty("PORTAIS_AVISADOS") || "{}");
  var porAvisar = parados.filter(function (p) { return agora - (avisados[p.portal] || 0) > 864e5; });
  if (!porAvisar.length) return;
  var conta = Session.getEffectiveUser().getEmail();
  var linhas = porAvisar.map(function (p) {
    return "- " + p.portal + ": último anúncio a " + Utilities.formatDate(new Date(p.ultimo_em), "Europe/Lisbon", "dd/MM 'às' HH:mm");
  });
  var corpo =
    "Estes portais mandavam alertas para o Cockpit e estão calados há mais de 36 horas:\n\n" + linhas.join("\n") +
    "\n\nO que ver, na conta " + conta + ":\n" +
    "1. Se os emails do portal estão a chegar (podem estar no spam ou noutra pasta).\n" +
    "2. Se a pesquisa guardada no portal ainda existe e tem os alertas por email ligados.\n" +
    "3. Se os emails chegam mas não entram no Cockpit, o portal pode ter mudado o formato: avisa o Claude.\n\n" +
    "Cada portal volta a ser lembrado daqui a um dia se continuar calado.\n\nRotina do Gmail do Cockpit (" + conta + ")";
  var assunto = "Cockpit: " + porAvisar.map(function (p) { return p.portal; }).join(", ") + (porAvisar.length === 1 ? " deixou" : " deixaram") + " de mandar alertas";
  MailApp.sendEmail(props.getProperty("AVISAR_PARA") || AVISAR_PARA, assunto, corpo);
  porAvisar.forEach(function (p) { avisados[p.portal] = agora; });
  props.setProperty("PORTAIS_AVISADOS", JSON.stringify(avisados));
}

/**
 * O "from:" do Gmail também procura no nome que o remetente escolhe ("idealista.pt" <alguem@gmail.com>), por isso
 * confirma-se o endereço verdadeiro: tem de ser do domínio de um portal, ou de um subdomínio dele.
 */
function eDePortal(de) {
  var m = String(de).match(/<([^<>]*)>\s*$/);
  var endereco = (m ? m[1] : String(de)).trim().toLowerCase();
  var dominio = endereco.slice(endereco.lastIndexOf("@") + 1);
  return REMETENTES.some(function (r) {
    return endereco === r || dominio === r || dominio.slice(-(r.length + 1)) === "." + r;
  });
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

/**
 * Diagnóstico à mão (escolher "testar" e carregar em Executar): escreve no registo se o Cockpit aceita o segredo, quantos
 * alertas há por ler, o último lido, os acionadores e as falhas seguidas. Não lê nem marca nenhum email.
 */
function testar() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty("COCKPIT_URL");
  if (!url || !props.getProperty("MERCADO_SEGREDO")) throw new Error("Faltam COCKPIT_URL e MERCADO_SEGREDO nas propriedades do script.");
  var r = UrlFetchApp.fetch(url.replace(/\/recolher$/, "/zonas"), {
    method: "post",
    headers: { Authorization: "Bearer " + props.getProperty("MERCADO_SEGREDO") },
    muteHttpExceptions: true,
    followRedirects: false,
  });
  var codigo = r.getResponseCode();
  console.log("Cockpit: " + codigo + (codigo === 200 ? " (segredo certo; " + JSON.parse(r.getContentText()).zonas.length + " zonas sem alertas)" : " (" + r.getContentText().slice(0, 120) + ")"));
  var ultimo = props.getProperty("ULTIMO");
  var desde = Number(ultimo || Date.now() - DIAS_INICIAIS * 864e5);
  var porLer = GmailApp.search("from:(" + REMETENTES.join(" OR ") + ") after:" + Math.floor(desde / 1000 - 3600), 0, 100).length;
  console.log(
    "Conversas de alertas por ler: " + porLer + "; último lido: " + (ultimo ? new Date(Number(ultimo)).toISOString() : "nenhum") +
      "; no spam: " + GmailApp.search("in:spam from:(" + REMETENTES.join(" OR ") + ")", 0, 100).length +
      "; acionadores: " + ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }).join(", ") +
      "; falhas seguidas: " + (props.getProperty("FALHAS") || 0)
  );
}

/** Para voltar a ler tudo desde o início (por exemplo depois de mudar a leitura no Cockpit). */
function recomecar() {
  PropertiesService.getScriptProperties().deleteProperty("ULTIMO");
}

function etiqueta(nome) {
  return GmailApp.getUserLabelByName(nome) || GmailApp.createLabel(nome);
}
