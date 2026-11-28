"use strict";

/*
 * Testes de navegação (seção 12.4) com Playwright e relógio controlado.
 * Execução: node --test tests/browser/navegacao.test.js
 * Outros navegadores: NAVEGADORES=chromium,firefox,webkit node --test tests/browser/navegacao.test.js
 */
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { createServer } = require("node:http");
const { extname, resolve, sep } = require("node:path");
const { after, before, test } = require("node:test");
const { pathToFileURL } = require("node:url");
const playwright = require("playwright");

const publico = resolve(__dirname, "../../public");
const urlArquivo = pathToFileURL(resolve(publico, "index.html")).href;
const prefixo = "/prototipo/";
const tipos = new Map([
  [".html", "text/html; charset=utf-8"], [".css", "text/css; charset=utf-8"], [".js", "text/javascript; charset=utf-8"],
  [".svg", "image/svg+xml"], [".webp", "image/webp"], [".png", "image/png"], [".woff2", "font/woff2"],
]);
const QUARTA = "?relogio=2026-12-02T10:00";

let navegadores = {};
let servidor;
let urlHttp;

before(async () => {
  for (const nome of ["chromium", "firefox", "webkit"]) {
    try {
      navegadores[nome] = await playwright[nome].launch();
    } catch {
      navegadores[nome] = null;
    }
  }
  servidor = createServer(async (pedido, resposta) => {
    const caminho = new URL(pedido.url, "http://127.0.0.1").pathname;
    if (!caminho.startsWith(prefixo)) {
      resposta.writeHead(404).end();
      return;
    }
    const local = resolve(publico, decodeURIComponent(caminho.slice(prefixo.length)) || "index.html");
    if (!local.startsWith(publico + sep) && local !== publico) {
      resposta.writeHead(404).end();
      return;
    }
    try {
      const conteudo = await readFile(local.endsWith(sep) || local === publico ? resolve(publico, "index.html") : local);
      resposta.writeHead(200, { "Content-Type": tipos.get(extname(local)) || "application/octet-stream" });
      resposta.end(conteudo);
    } catch {
      resposta.writeHead(404).end();
    }
  });
  await new Promise((pronto) => servidor.listen(0, "127.0.0.1", pronto));
  urlHttp = `http://127.0.0.1:${servidor.address().port}${prefixo}`;
});

after(async () => {
  for (const navegador of Object.values(navegadores)) await navegador?.close();
  await new Promise((pronto) => (servidor ? servidor.close(pronto) : pronto()));
});

/*
 * Abre a página com relógio controlado e verifica, ao final, que não houve
 * erro de console, violação de CSP, requisição externa nem pedido de permissão.
 */
async function abrir(exercicio, opcoes = {}) {
  const {
    largura = 375, altura = 812, http = false, busca = "", relogio = "2026-11-28T15:00:00", permissoes, geolocalizacao,
    esquema = "light", navegador = "chromium", movimento = "reduce",
  } = opcoes;
  const instancia = navegadores[navegador];
  const url = `${http ? urlHttp : urlArquivo}${busca}`;
  const contexto = await instancia.newContext({
    viewport: { width: largura, height: altura }, colorScheme: esquema, reducedMotion: movimento, locale: "pt-BR",
    permissions: permissoes, geolocation: geolocalizacao,
  });
  const pagina = await contexto.newPage();
  const erros = [];
  const externas = [];
  const origem = http ? new URL(urlHttp).origin : null;
  pagina.on("pageerror", (erro) => erros.push(`pageerror: ${erro.message}`));
  pagina.on("console", (mensagem) => {
    if (mensagem.type() === "error" || /Content Security Policy|CSP/i.test(mensagem.text())) erros.push(`console: ${mensagem.text()}`);
  });
  pagina.on("requestfailed", (pedido) => {
    if (!pedido.url().startsWith("blob:")) erros.push(`falhou: ${pedido.url()}`);
  });
  pagina.on("request", (pedido) => {
    const destino = new URL(pedido.url());
    if (["fetch", "xhr", "websocket", "eventsource"].includes(pedido.resourceType())) externas.push(`${pedido.resourceType()} ${pedido.url()}`);
    if (/^https?:$/.test(destino.protocol) && destino.origin !== origem) externas.push(pedido.url());
  });
  await pagina.addInitScript(() => {
    window.__permissoes = [];
    if (navigator.geolocation) {
      const original = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      navigator.geolocation.getCurrentPosition = (...argumentos) => {
        window.__permissoes.push("geolocalizacao");
        return original(...argumentos);
      };
    }
    if (window.Notification) {
      window.Notification.requestPermission = () => {
        window.__permissoes.push("notificacao");
        return Promise.resolve("denied");
      };
    }
  });
  await pagina.clock.install({ time: new Date(relogio) });
  pagina.setDefaultTimeout(5000);
  try {
    await pagina.goto(url);
    await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    await exercicio(pagina, contexto);
    assert.deepEqual(erros, [], "sem erros de console ou CSP");
    assert.deepEqual(externas, [], "sem requisições de rede proibidas ou externas");
  } finally {
    await contexto.close();
  }
}

async function esperarRespostas(pagina) {
  for (let volta = 0; volta < 40; volta += 1) {
    await pagina.waitForTimeout(15);
    const vazias = await pagina.evaluate(() => window.SeuZe.app.filasVazias());
    if (vazias) break;
    await pagina.clock.runFor(2100);
  }
  await pagina.clock.runFor(500);
}

async function digitar(pagina, texto) {
  await pagina.locator("#campo").fill(texto);
  await pagina.locator("#campo").press("Enter");
  await esperarRespostas(pagina);
}

function botao(pagina, nome) {
  return pagina.getByRole("button", { name: nome, exact: typeof nome === "string" });
}

async function tocar(pagina, nome) {
  await botao(pagina, nome).last().click();
  await esperarRespostas(pagina);
}

async function escolherNaLista(pagina, rotulo, linha) {
  await botao(pagina, rotulo).last().click();
  const folha = pagina.locator("#folha");
  await folha.getByRole("radio", { name: linha, exact: typeof linha === "string" }).first().check();
  await folha.getByRole("button", { name: "Enviar" }).click();
  await esperarRespostas(pagina);
}

async function controleDemo(pagina, nome) {
  const barra = pagina.locator("#demo-barra");
  if (await barra.isVisible()) {
    await barra.getByRole("button", { name: nome, exact: true }).click();
  } else {
    await botao(pagina, "Abrir controles de demonstração").click();
    await pagina.locator("#demo-folha").getByRole("button", { name: nome, exact: true }).click();
  }
  await esperarRespostas(pagina);
}

async function cenario(pagina, titulo) {
  await controleDemo(pagina, "Cenários");
  await pagina.locator("#folha").getByRole("button", { name: new RegExp(`^${titulo}`) }).click();
  await esperarRespostas(pagina);
}

async function textos(pagina) {
  return pagina.locator("#mensagens .linha").allInnerTexts();
}

async function ultimaDoZe(pagina) {
  return pagina.locator("#mensagens .linha-entrada").last().innerText();
}

async function verTexto(pagina, padrao) {
  const todos = (await textos(pagina)).join("\n");
  assert.match(todos, padrao instanceof RegExp ? padrao : new RegExp(padrao.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
}

async function pedidoAtual(pagina) {
  return pagina.evaluate(() => window.__pedido && window.__pedido());
}

async function instalarInspetor(pagina) {
  await pagina.evaluate(() => {
    window.__pedido = () => {
      const sessao = window.SeuZe.app.sessao();
      const pedido = sessao.pedidos.find((item) => item.id === sessao.atualId);
      return pedido ? { estado: pedido.estado, versao: pedido.versao, profissionalId: pedido.profissionalId, regiao: pedido.regiao, avaliacao: pedido.avaliacao } : null;
    };
  });
}

// ---------- Testes ----------

test("abertura vazia: sem permissões, sem erros, sem rede externa, campo pronto", async () => {
  await abrir(async (pagina) => {
    assert.equal(await pagina.locator("#mensagens .linha").count(), 0);
    assert.equal(await pagina.locator("#mensagens .separador").count(), 0, "sem separador com a conversa vazia");
    assert.equal(await pagina.locator(".contato-nome").innerText(), "Seu Zé");
    assert.equal(await pagina.locator("#contato-status").innerText(), "Conta comercial");
    assert.ok(await pagina.locator("#campo").isVisible());
    assert.deepEqual(await pagina.evaluate(() => window.__permissoes), []);
    const csp = await pagina.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
    assert.match(csp, /connect-src 'none'/);
  });
});

test("jornada completa só digitando, da saudação à avaliação", async () => {
  await abrir(async (pagina) => {
    await instalarInspetor(pagina);
    await digitar(pagina, "Oi");
    await verTexto(pagina, "Oi! Eu sou o Seu Zé");
    await digitar(pagina, "minha torneira está pingando");
    await digitar(pagina, "amanhã à tarde");
    await digitar(pagina, "zona sul");
    await digitar(pagina, "sem foto");
    await digitar(pagina, "pode buscar");
    await verTexto(pagina, "Encontrei 3 profissionais para amanhã à tarde na região Zona Sul:");
    await digitar(pagina, "a primeira");
    await digitar(pagina, "sim");
    assert.equal((await pedidoAtual(pagina)).estado, "pending");
    await controleDemo(pagina, "Profissional");
    await digitar(pagina, "aceito");
    await controleDemo(pagina, "Cliente");
    await verTexto(pagina, /Boa notícia: a Ana aceitou/);
    await digitar(pagina, "sim");
    assert.equal((await pedidoAtual(pagina)).estado, "reserved");
    await controleDemo(pagina, "Avançar para depois do serviço");
    await controleDemo(pagina, "Profissional");
    await digitar(pagina, "concluí");
    await digitar(pagina, "manter");
    await verTexto(pagina, "Comissão do Seu Zé (15%): R$ 27,00");
    await controleDemo(pagina, "Cliente");
    await digitar(pagina, "deu certo");
    await digitar(pagina, "5");
    assert.equal((await pedidoAtual(pagina)).avaliacao, 5);
    await verTexto(pagina, "Obrigado! Quando precisar de outro serviço");
  }, { busca: QUARTA });
});

test("jornada completa só com botões e listas", async () => {
  await abrir(async (pagina) => {
    await instalarInspetor(pagina);
    await digitar(pagina, "Oi");
    await escolherNaLista(pagina, "Ver serviços", /Torneira pingando/);
    await tocar(pagina, "Pingando");
    await tocar(pagina, "Escolher dia");
    await botao(pagina, "Enviar localização").last().click();
    await pagina.locator("#folha").getByRole("button", { name: /Zona Sul/ }).click();
    await esperarRespostas(pagina);
    await escolherNaLista(pagina, "Escolher dia", /Amanhã/);
    await tocar(pagina, "Tarde, 13h às 18h");
    await tocar(pagina, "Seguir sem foto");
    await tocar(pagina, "Buscar profissionais");
    await escolherNaLista(pagina, "Escolher", /Ana Ribeiro/);
    await tocar(pagina, "Enviar pedido");
    await controleDemo(pagina, "Simular resposta do profissional");
    await tocar(pagina, "Confirmar");
    assert.equal((await pedidoAtual(pagina)).estado, "reserved");
    await controleDemo(pagina, "Avançar para depois do serviço");
    await controleDemo(pagina, "Simular resposta do profissional");
    await tocar(pagina, "Deu certo");
    await escolherNaLista(pagina, "Avaliar", /5 Excelente/);
    assert.equal((await pedidoAtual(pagina)).avaliacao, 5);
    const escolhido = pagina.locator(".botao-resposta.escolhida", { hasText: "Confirmar" });
    assert.equal(await escolhido.count(), 1, "botão usado fica marcado");
    assert.ok(await escolhido.isDisabled());
  }, { busca: QUARTA });
});

test("primeira mensagem com vários dados: o Seu Zé pergunta só o que falta", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Estou no Centro e quero instalar uma luminária amanhã");
    await verTexto(pagina, "Oi! Sou o Seu Zé. Entendi: instalar luminária, serviço de eletricidade.");
    await tocar(pagina, "Só nesse ponto");
    assert.match(await ultimaDoZe(pagina), /Qual período fica melhor\?/);
    const todos = (await textos(pagina)).join("\n");
    assert.doesNotMatch(todos, /Em qual região/);
    assert.doesNotMatch(todos, /Qual dia fica melhor/);
  }, { busca: QUARTA });
});

test("Como funciona? e Quanto custa? na etapa de descrição", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Preciso de um encanador");
    await digitar(pagina, "Como funciona?");
    await verTexto(pagina, "Eu indico até 3 profissionais disponíveis na sua região e horário.");
    assert.match(await ultimaDoZe(pagina), /Me conta o que está acontecendo/);
    await digitar(pagina, "Quanto custa?");
    await verTexto(pagina, "O valor é combinado com o profissional.");
    await digitar(pagina, "o registro do banheiro não fecha");
    await verTexto(pagina, "Está pingando ou escorrendo sem parar?");
  }, { busca: QUARTA });
});

test("recusa, outro horário e troca de profissional", async () => {
  await abrir(async (pagina) => {
    await instalarInspetor(pagina);
    await cenario(pagina, "Recusa");
    await controleDemo(pagina, "Simular resposta do profissional");
    await verTexto(pagina, "O Rui não vai conseguir atender. Separei outras opções para você:");
    await escolherNaLista(pagina, "Escolher", /Ana Ribeiro/);
    await tocar(pagina, "Enviar pedido");
    await controleDemo(pagina, "Profissional");
    await tocar(pagina, "Aceitar");
    await controleDemo(pagina, "Cliente");
    await tocar(pagina, "Trocar profissional");
    await verTexto(pagina, "Certo, cancelei a solicitação para a Ana. Vou buscar outras opções.");
    await controleDemo(pagina, "Profissional");
    await verTexto(pagina, "O cliente escolheu outro profissional e esta solicitação foi cancelada.");

    await cenario(pagina, "Outro horário");
    await controleDemo(pagina, "Simular resposta do profissional");
    await controleDemo(pagina, "Cliente");
    await verTexto(pagina, /O Bento não consegue às 13:30, mas pode amanhã às 16:00\. Serve\?/);
    await tocar(pagina, "Serve, confirmar");
    assert.equal((await pedidoAtual(pagina)).estado, "reserved");
  });
});

test("sem profissionais e recuperação por alternativa", async () => {
  await abrir(async (pagina) => {
    await instalarInspetor(pagina);
    await cenario(pagina, "Sem profissionais");
    await verTexto(pagina, "Não encontrei ninguém livre hoje à tarde.");
    await tocar(pagina, "Amanhã à tarde");
    await verTexto(pagina, /Encontrei 3 profissionais para amanhã à tarde na região Centro/);
    assert.match(await pagina.locator(".demo-relogio").first().textContent(), /Relógio simulado: dom 06\/12/);
  });
});

test("alteração após aceite e após confirmação; botão antigo não altera o pedido", async () => {
  await abrir(async (pagina) => {
    await instalarInspetor(pagina);
    await cenario(pagina, "Pedido pronto para buscar");
    await tocar(pagina, "Buscar profissionais");
    await digitar(pagina, "quero a Ana");
    await tocar(pagina, "Enviar pedido");
    await controleDemo(pagina, "Simular resposta do profissional");
    const confirmarAntigo = pagina.locator(".botao-resposta", { hasText: "Confirmar" }).last();
    await digitar(pagina, "na verdade é sexta");
    await verTexto(pagina, "Como você mudou o dia, o pedido anterior para a Ana foi cancelado. Vou buscar de novo.");
    const antes = await pedidoAtual(pagina);
    await confirmarAntigo.click();
    await esperarRespostas(pagina);
    assert.deepEqual(await pedidoAtual(pagina), antes);
    assert.match(await ultimaDoZe(pagina), /Essa opção era de uma mensagem anterior e não vale mais\./);
    assert.ok(await confirmarAntigo.isDisabled());

    await cenario(pagina, "Remarcação");
    await pagina.locator("#campo").press("Enter");
    await esperarRespostas(pagina);
    await verTexto(pagina, "Mudar isso cancela a confirmação atual com a Lia e preciso pedir de novo. Quer continuar?");
    await tocar(pagina, "Sim, mudar");
    assert.equal((await pedidoAtual(pagina)).estado, "pending");
    await controleDemo(pagina, "Profissional");
    await verTexto(pagina, "Remarcação 🔧");
  });
});

test("emergência bloqueia agendamento até Já está seguro", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Emergência");
    assert.equal(await pagina.locator("#campo").inputValue(), "Estou sentindo cheiro de gás na cozinha");
    await pagina.locator("#campo").press("Enter");
    await esperarRespostas(pagina);
    await verTexto(pagina, "Cheiro de gás pode ser perigoso.");
    await digitar(pagina, "minha torneira está pingando");
    assert.match(await ultimaDoZe(pagina), /Por segurança, só sigo quando o local estiver seguro/);
    await tocar(pagina, "Já está seguro");
    await digitar(pagina, "minha torneira está pingando");
    await verTexto(pagina, "Entendi: torneira pingando, serviço de hidráulica.");
  });
});

test("localização concedida: só a precisão aparece e nada de coordenadas", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "minha torneira está pingando");
    await digitar(pagina, "amanhã à tarde");
    assert.deepEqual(await pagina.evaluate(() => window.__permissoes), [], "nenhum pedido antes do toque");
    await botao(pagina, "Enviar localização").last().click();
    await pagina.locator("#folha").getByRole("button", { name: /Enviar sua localização atual/ }).click();
    await pagina.waitForFunction(() => document.querySelectorAll(".balao-localizacao").length > 0);
    await esperarRespostas(pagina);
    await verTexto(pagina, "Localização atual");
    await verTexto(pagina, /Precisão de cerca de 25 m/);
    await verTexto(pagina, "Recebi sua localização.");
    const html = await pagina.content();
    assert.doesNotMatch(html, /-23[.,]5|-46[.,]6/, "coordenadas não aparecem no DOM");
    assert.doesNotMatch(pagina.url(), /-23|-46/);
    assert.deepEqual(await pagina.evaluate(() => window.__permissoes), ["geolocalizacao"]);
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.temPosicao()), true);
    await escolherNaLista(pagina, "Ver regiões", /Zona Norte/);
    await controleDemo(pagina, "Reiniciar");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.temPosicao()), false, "coordenadas apagadas no Reiniciar");
  }, { http: true, permissoes: ["geolocation"], geolocalizacao: { latitude: -23.55, longitude: -46.63, accuracy: 25 } });
});

test("localização negada e região de demonstração", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "minha torneira está pingando");
    await digitar(pagina, "amanhã à tarde");
    await botao(pagina, "Enviar localização").last().click();
    await pagina.locator("#folha").getByRole("button", { name: /Enviar sua localização atual/ }).click();
    await pagina.waitForTimeout(200);
    await esperarRespostas(pagina);
    await verTexto(pagina, "Não consegui pegar sua localização. Pode digitar a região ou escolher uma região de demonstração.");
    await botao(pagina, "Anexar").click();
    await pagina.locator("#folha").getByRole("button", { name: "Localização" }).click();
    await pagina.locator("#folha").getByRole("button", { name: /Zona Leste/ }).click();
    await esperarRespostas(pagina);
    await verTexto(pagina, "Região de demonstração");
    assert.match(await ultimaDoZe(pagina), /foto/);
  }, { http: true, permissoes: [] });
});

test("fotos: exemplo de cada categoria, aparelho, cancelar prévia e visualizador", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "minha torneira está pingando");
    for (const categoria of ["hidráulica", "eletricidade", "pequenos reparos"]) {
      await botao(pagina, "Anexar").click();
      await pagina.locator("#folha").getByRole("button", { name: "Galeria" }).click();
      await pagina.locator("#folha .lista-secao").first().waitFor();
      const secao = pagina.locator("#folha .lista-secao", { hasText: `Exemplos de ${categoria}` });
      assert.equal(await secao.count(), 1);
      const fotos = pagina.locator("#folha .foto-exemplo");
      assert.equal(await fotos.count(), 9);
      const alvo = pagina.locator(`#folha .grade-fotos`).nth(["hidráulica", "eletricidade", "pequenos reparos"].indexOf(categoria)).locator(".foto-exemplo").first();
      assert.match(await alvo.getAttribute("aria-label"), /^Imagem ilustrativa:/);
      await alvo.click();
      await pagina.locator("#previa-legenda").fill(`Foto de ${categoria}`);
      await pagina.getByRole("button", { name: "Enviar foto" }).click();
      await esperarRespostas(pagina);
    }
    assert.equal(await pagina.locator("#mensagens .balao-imagem").count(), 3);

    await botao(pagina, "Câmera").click();
    await pagina.locator("#folha").getByRole("button", { name: /^Imagem ilustrativa/ }).first().click();
    await pagina.getByRole("button", { name: "Cancelar envio" }).click();
    await pagina.waitForTimeout(50);
    assert.equal(await pagina.locator("#mensagens .balao-imagem").count(), 3, "cancelar na prévia não envia");

    await botao(pagina, "Anexar").click();
    await pagina.locator("#folha").getByRole("button", { name: "Galeria" }).click();
    const [seletor] = await Promise.all([pagina.waitForEvent("filechooser"), pagina.locator("#folha").getByRole("button", { name: "Escolher do aparelho" }).click()]);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await seletor.setFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
    await pagina.getByRole("button", { name: "Enviar foto" }).click();
    await esperarRespostas(pagina);
    assert.equal(await pagina.locator("#mensagens .balao-imagem").count(), 4);
    assert.match(await pagina.locator("#mensagens .balao-imagem img").last().getAttribute("src"), /^blob:/);

    await botao(pagina, "Anexar").click();
    await pagina.locator("#folha").getByRole("button", { name: "Galeria" }).click();
    const [outro] = await Promise.all([pagina.waitForEvent("filechooser"), pagina.locator("#folha").getByRole("button", { name: "Escolher do aparelho" }).click()]);
    await outro.setFiles({ name: "nota.txt", mimeType: "text/plain", buffer: Buffer.from("texto") });
    await pagina.waitForTimeout(30);
    assert.match(await pagina.locator("#aviso").innerText(), /não é uma imagem/);

    const miniatura = pagina.locator("#mensagens .miniatura").first();
    await miniatura.click();
    assert.ok(await pagina.locator("#visualizador").isVisible());
    await pagina.keyboard.press("Escape");
    assert.equal(await pagina.locator("#visualizador").isVisible(), false);
    await controleDemo(pagina, "Reiniciar");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.urlsTemporarias()), 0, "URLs revogadas no Reiniciar");
  }, { busca: QUARTA });
});

test("perfil, ampliação do avatar, lista de conversas e retorno sem perder nada", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    const antes = await textos(pagina);
    await botao(pagina, "Dados de Seu Zé").click();
    const perfil = pagina.locator("#perfil");
    assert.ok(await perfil.isVisible());
    await verTextoEm(perfil, "Conta comercial");
    await verTextoEm(perfil, "Te ajudo a contratar encanador, eletricista e pequenos reparos pelo WhatsApp.");
    await verTextoEm(perfil, "Serviços domésticos");
    await verTextoEm(perfil, /Conta de demonstração do projeto acadêmico ZeTech \(MBA FIAP\)/);
    const texto = await perfil.innerText();
    assert.doesNotMatch(texto, /@|https?:|\(\d{2}\)|Rua /, "sem e-mail, site, telefone ou endereço");
    const chave = perfil.getByRole("switch", { name: /Silenciar notificações/ });
    assert.equal(await chave.getAttribute("aria-checked"), "false");
    await chave.click();
    assert.equal(await chave.getAttribute("aria-checked"), "true");
    await perfil.getByRole("button", { name: "Ampliar foto do perfil" }).click();
    assert.ok(await pagina.locator("#visualizador").isVisible());
    await pagina.keyboard.press("Escape");
    await perfil.getByRole("button", { name: "Voltar à conversa" }).click();
    await botao(pagina, "Voltar para as conversas").click();
    const item = pagina.getByRole("button", { name: /^Seu Zé\./ });
    assert.ok(await item.isVisible());
    assert.match(await item.innerText(), /Te ajudo a encontrar/);
    await item.click();
    assert.deepEqual(await textos(pagina), antes);
  });
});

async function verTextoEm(local, padrao) {
  const texto = await local.innerText();
  if (padrao instanceof RegExp) assert.match(texto, padrao);
  else assert.ok(texto.includes(padrao), `esperava "${padrao}"`);
}

test("cada controle da tabela 8.8 produz o comportamento previsto", async () => {
  await abrir(async (pagina) => {
    const aviso = async (texto) => {
      await pagina.waitForTimeout(40);
      assert.equal(await pagina.locator("#aviso").innerText(), texto);
      assert.equal(await pagina.locator("#aviso").getAttribute("role"), "status");
    };
    await botao(pagina, "Chamada de vídeo").click();
    await aviso("Chamadas não estão disponíveis nesta demonstração.");
    await botao(pagina, "Ligar").click();
    await aviso("Chamadas não estão disponíveis nesta demonstração.");
    await botao(pagina, "Mensagem de voz").click();
    await aviso("Mensagens de voz não estão disponíveis nesta demonstração. Digite sua mensagem.");
    await botao(pagina, "Câmera").click();
    await aviso("Câmera indisponível nesta demonstração. Use a Galeria.");
    assert.ok(await pagina.locator("#folha").getByRole("heading", { name: "Galeria" }).isVisible());
    await pagina.keyboard.press("Escape");
    for (const [item, texto] of [["Documento", "Envio de documentos não está disponível nesta demonstração."], ["Áudio", "Envio de áudio não está disponível nesta demonstração."], ["Contato", "Envio de contatos não está disponível nesta demonstração."]]) {
      await botao(pagina, "Anexar").click();
      await pagina.locator("#folha").getByRole("button", { name: item }).click();
      await aviso(texto);
    }
    await botao(pagina, "Emojis").click();
    await pagina.locator("#folha").getByRole("button", { name: "Inserir 👍" }).click();
    await pagina.waitForTimeout(30);
    assert.equal(await pagina.locator("#campo").inputValue(), "👍");
    assert.equal(await botao(pagina, "Enviar mensagem").count(), 1, "botão vira enviar com texto");
    await pagina.locator("#campo").fill("");
    await botao(pagina, "Mais opções").click();
    const menu = pagina.getByRole("menu");
    assert.ok(await menu.isVisible());
    await menu.getByRole("menuitem", { name: "Pesquisar" }).click();
    await aviso("A pesquisa não está disponível nesta demonstração.");
    await botao(pagina, "Mais opções").click();
    await menu.getByRole("menuitem", { name: "Dados da empresa" }).click();
    assert.ok(await pagina.locator("#perfil").isVisible());
    for (const [rotulo, texto] of [["Áudio", "Chamadas não estão disponíveis nesta demonstração."], ["Vídeo", "Chamadas não estão disponíveis nesta demonstração."], ["Pesquisar", "A pesquisa não está disponível nesta demonstração."]]) {
      await pagina.locator("#perfil").getByRole("button", { name: rotulo, exact: true }).click();
      await aviso(texto);
    }
    await pagina.keyboard.press("Escape");
    await digitar(pagina, "Oi");
    await botao(pagina, "Mais opções").click();
    await menu.getByRole("menuitem", { name: "Limpar conversa" }).click();
    await pagina.locator("#confirmar").getByRole("button", { name: "Limpar conversa" }).click();
    await pagina.waitForTimeout(30);
    assert.equal(await pagina.locator("#mensagens .linha").count(), 0, "limpar conversa equivale a Reiniciar");
  });
});

test("cada cenário carrega o estado e o relógio previstos; Reiniciar volta ao relógio real", async () => {
  await abrir(async (pagina) => {
    const esperado = {
      "Conversa livre": { relogio: null, linhas: 0 },
      "Pedido pronto para buscar": { relogio: "qua 02/12 10:00", ultima: /Confere se está tudo certo/ },
      Recusa: { relogio: "qua 02/12 10:00", ultima: /Pedido enviado para o Rui/ },
      "Outro horário": { relogio: "qua 02/12 10:00", ultima: /Pedido enviado para o Bento/ },
      "Sem profissionais": { relogio: "dom 06/12 10:00", ultima: /Tenho estes horários livres/ },
      Cancelamento: { relogio: "qua 02/12 10:00", rascunho: "Quero cancelar" },
      "Remarcação": { relogio: "qua 02/12 10:00", rascunho: "Na verdade prefiro sexta de manhã" },
      "Pedido urgente à noite": { relogio: "ter 01/12 21:30", linhas: 0, rascunho: "É urgente, o cano da pia estourou e está escorrendo" },
      "Emergência": { relogio: null, linhas: 0, rascunho: "Estou sentindo cheiro de gás na cozinha" },
      "Serviço não atendido": { relogio: null, linhas: 0, rascunho: "Preciso de um pintor" },
      "Profissional com pedido recebido": { relogio: "qua 02/12 10:00", ultima: /Novo pedido/, perspectiva: "profissional" },
      "Pós-serviço": { relogio: "qua 02/12 16:00", ultima: /Pronto, está confirmado ✅ Lia Nunes, hoje às 13:30/ },
    };
    for (const [titulo, dados] of Object.entries(esperado)) {
      await cenario(pagina, titulo);
      const indicador = pagina.locator(".demo-relogio").first();
      if (dados.relogio) assert.equal(await indicador.textContent(), `Relógio simulado: ${dados.relogio}`, titulo);
      else assert.equal(await indicador.isHidden(), true, titulo);
      if (dados.linhas !== undefined) assert.equal(await pagina.locator("#mensagens .linha").count(), dados.linhas, titulo);
      if (dados.ultima) assert.match((await textos(pagina)).join("\n"), dados.ultima, titulo);
      if (dados.rascunho) assert.equal(await pagina.locator("#campo").inputValue(), dados.rascunho, titulo);
      assert.equal(await pagina.evaluate(() => window.SeuZe.app.perspectiva()), dados.perspectiva || "cliente", titulo);
    }
    await controleDemo(pagina, "Reiniciar");
    assert.equal(await pagina.locator(".demo-relogio").first().isHidden(), true);
    await digitar(pagina, "Oi");
    assert.match(await pagina.locator("#mensagens time").first().innerText(), /^15:0\d$/);
  });
});

test("relógio real: a hora da primeira mensagem é a do aparelho", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    assert.equal(await pagina.locator("#mensagens time").first().innerText(), "08:17");
    assert.equal(await pagina.locator("#mensagens .separador").first().innerText(), "Hoje");
  }, { relogio: "2026-11-28T08:17:00" });
});

test("?relogio= fixa o início; parâmetro inválido usa o relógio real", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    assert.equal(await pagina.locator("#mensagens time").first().innerText(), "10:00");
    assert.match(await pagina.locator(".demo-relogio").first().textContent(), /qua 02\/12 10:0\d/);
  }, { busca: QUARTA });
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    assert.equal(await pagina.locator("#mensagens time").first().innerText(), "15:00");
    assert.equal(await pagina.locator(".demo-relogio").first().isHidden(), true);
  }, { busca: "?relogio=ontem" });
});

test("tiques em três estágios e digitando antes das respostas", async () => {
  await abrir(async (pagina) => {
    await pagina.locator("#campo").fill("Oi");
    await pagina.locator("#campo").press("Enter");
    const tiques = () => pagina.locator("#mensagens .linha-saida .tiques").last();
    assert.equal(await tiques().getAttribute("aria-label"), "enviada");
    assert.equal(await tiques().locator("path").count(), 1, "um tique");
    assert.equal(await pagina.locator("#contato-status").innerText(), "Conta comercial");
    await pagina.clock.runFor(400);
    assert.equal(await tiques().getAttribute("aria-label"), "entregue");
    assert.equal(await tiques().locator("path").count(), 2, "dois tiques cinzas");
    await pagina.clock.runFor(400);
    assert.equal(await tiques().getAttribute("aria-label"), "lida", "azuis quando o Seu Zé começa a digitar");
    assert.equal(await pagina.locator("#contato-status").innerText(), "digitando…");
    assert.equal(await pagina.locator("#mensagens .linha-entrada").count(), 0, "resposta só depois do digitando");
    await esperarRespostas(pagina);
    assert.equal(await pagina.locator("#mensagens .linha-saida .tiques").last().getAttribute("aria-label"), "lida");
    assert.ok((await pagina.locator("#mensagens .linha-saida .tiques").last().getAttribute("class")).includes("status-lida"));
    assert.equal(await pagina.locator("#contato-status").innerText(), "Conta comercial");
    assert.ok(await pagina.locator("#mensagens .linha-entrada").count() >= 2);
  }, { movimento: "no-preference" });
});

test("fila: o campo aceita texto enquanto o Seu Zé responde", async () => {
  await abrir(async (pagina) => {
    await pagina.locator("#campo").fill("Oi");
    await pagina.locator("#campo").press("Enter");
    await pagina.locator("#campo").fill("minha torneira está pingando");
    await pagina.locator("#campo").press("Enter");
    assert.equal(await pagina.locator("#mensagens .linha-saida").count(), 2);
    await esperarRespostas(pagina);
    await verTexto(pagina, "Entendi: torneira pingando, serviço de hidráulica.");
  });
});

test("rolagem: longe do fim aparece o botão de ir para o fim com contador", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Pedido pronto para buscar");
    await tocar(pagina, "Buscar profissionais");
    await pagina.locator("#campo").fill("Quanto custa?");
    await pagina.locator("#campo").press("Enter");
    await pagina.evaluate(() => { document.querySelector("#mensagens").scrollTop = 0; });
    await esperarRespostas(pagina);
    const irFim = pagina.locator(".ir-fim");
    assert.ok(await irFim.isVisible(), "botão de ir para o fim visível");
    assert.equal(await pagina.locator("#ir-fim-contador").innerText(), "1");
    await irFim.click();
    assert.equal(await irFim.isVisible(), false);
  }, { altura: 640 });
});

test("navegação só por teclado: lista, botões e folhas", async () => {
  await abrir(async (pagina) => {
    await pagina.locator("#campo").focus();
    await pagina.keyboard.type("Oi");
    await pagina.keyboard.press("Enter");
    await esperarRespostas(pagina);
    const verServicos = botao(pagina, "Ver serviços");
    await verServicos.focus();
    await pagina.keyboard.press("Enter");
    const folha = pagina.locator("#folha");
    assert.ok(await folha.isVisible());
    assert.equal(await pagina.evaluate(() => document.activeElement.type), "radio", "foco inicial na lista");
    await pagina.keyboard.press("ArrowDown");
    await pagina.keyboard.press("Space");
    for (let i = 0; i < 12; i += 1) {
      const nome = await pagina.evaluate(() => document.activeElement.getAttribute("aria-label"));
      if (nome === "Enviar") break;
      await pagina.keyboard.press("Tab");
    }
    await pagina.keyboard.press("Enter");
    await esperarRespostas(pagina);
    await verTexto(pagina, /Entendi: .*serviço de hidráulica/);
    await botao(pagina, "Emojis").focus();
    await pagina.keyboard.press("Enter");
    assert.ok(await folha.isVisible());
    await pagina.keyboard.press("Escape");
    assert.equal(await folha.isVisible(), false);
    assert.equal(await pagina.evaluate(() => document.activeElement.getAttribute("aria-label")), "Emojis", "foco devolvido ao controle de origem");
    await botao(pagina, "Mais opções").focus();
    await pagina.keyboard.press("Enter");
    await pagina.keyboard.press("ArrowDown");
    await pagina.keyboard.press("Escape");
    assert.equal(await pagina.getByRole("menu").isVisible(), false);
    const log = pagina.locator("#mensagens");
    assert.equal(await log.getAttribute("role"), "log");
    assert.equal(await log.getAttribute("aria-live"), "polite");
    const rotulo = await pagina.locator("#mensagens .linha-entrada .sr-only").first().innerText();
    assert.match(rotulo, /^Seu Zé, \d{2}:\d{2}:/);
  });
});

for (const [largura, altura] of [[320, 640], [375, 812], [430, 932], [1280, 860]]) {
  test(`layout em ${largura} px: sem rolagem horizontal, alvos de toque e última mensagem visível`, async () => {
    await abrir(async (pagina) => {
      await cenario(pagina, "Pedido pronto para buscar");
      await tocar(pagina, "Buscar profissionais");
      const medidas = await pagina.evaluate(() => ({ largura: document.documentElement.clientWidth, conteudo: document.documentElement.scrollWidth }));
      assert.ok(medidas.conteudo <= medidas.largura, "sem rolagem horizontal");
      const moldura = await pagina.locator("#moldura").boundingBox();
      if (largura >= 768) assert.ok(moldura.width <= 480 && moldura.x > 0, "moldura centralizada até 480 px");
      else assert.equal(Math.round(moldura.width), largura);
      const pequenos = await pagina.evaluate(() => [...document.querySelectorAll("button")].filter((item) => {
        const caixa = item.getBoundingClientRect();
        return caixa.width > 0 && caixa.height > 0 && (caixa.height < 43.5 || caixa.width < 43.5);
      }).map((item) => item.getAttribute("aria-label") || item.textContent.trim()));
      assert.deepEqual(pequenos, [], "alvos de toque de pelo menos 44 px");
      const ultima = pagina.locator("#mensagens .linha").last();
      assert.ok(await ultima.isVisible());
      const caixa = await ultima.boundingBox();
      const area = await pagina.locator("#mensagens").boundingBox();
      assert.ok(caixa.y + caixa.height <= area.y + area.height + 2, "última mensagem visível");
      await pagina.setViewportSize({ width: largura, height: Math.round(altura * 0.55) });
      await pagina.evaluate(() => document.querySelector("#mensagens").dispatchEvent(new Event("scroll")));
      await pagina.evaluate(() => { const area = document.querySelector("#mensagens"); area.scrollTop = area.scrollHeight; });
      const depois = await pagina.locator("#mensagens .linha").last().boundingBox();
      const areaDepois = await pagina.locator("#mensagens").boundingBox();
      assert.ok(depois.y + depois.height <= areaDepois.y + areaDepois.height + 2, "última mensagem visível com teclado virtual");
      assert.ok(await pagina.locator("#campo").isVisible());
    }, { largura, altura });
  });
}

test("abre por subdiretório HTTP com caminhos relativos", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    await verTexto(pagina, "Oi! Eu sou o Seu Zé");
    const avatar = await pagina.locator(".avatar-cabecalho").evaluate((imagem) => imagem.naturalWidth);
    assert.ok(avatar > 0, "avatar carregado");
  }, { http: true });
});

test("texto com HTML aparece como texto", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "<img src=x onerror=alert(1)><b>oi</b>");
    assert.equal(await pagina.locator("#mensagens img[src='x']").count(), 0);
    assert.equal(await pagina.locator("#mensagens b").count(), 0);
    await verTexto(pagina, "<img src=x onerror=alert(1)><b>oi</b>");
  });
});

test("tema escuro: cores do tema e contraste das mensagens", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    const cores = await pagina.evaluate(() => {
      const luminancia = (cor) => {
        const [r, g, b] = cor.match(/\d+/g).slice(0, 3).map(Number).map((valor) => {
          const canal = valor / 255;
          return canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const contraste = (a, b) => {
        const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      };
      const recebido = getComputedStyle(document.querySelector(".linha-entrada .balao"));
      const enviado = getComputedStyle(document.querySelector(".linha-saida .balao"));
      return {
        fundo: getComputedStyle(document.querySelector(".area-mensagens")).backgroundColor,
        recebido: recebido.backgroundColor,
        enviado: enviado.backgroundColor,
        contrasteRecebido: contraste(recebido.color, recebido.backgroundColor),
        contrasteEnviado: contraste(enviado.color, enviado.backgroundColor),
      };
    });
    assert.equal(cores.fundo, "rgb(11, 20, 26)");
    assert.equal(cores.recebido, "rgb(32, 44, 51)");
    assert.equal(cores.enviado, "rgb(0, 92, 75)");
    assert.ok(cores.contrasteRecebido >= 4.5 && cores.contrasteEnviado >= 4.5);
  }, { esquema: "dark" });
});

test("contraste AA no tema claro", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Pedido pronto para buscar");
    const falhas = await pagina.evaluate(() => {
      const luminancia = (cor) => {
        const [r, g, b] = cor.match(/[\d.]+/g).slice(0, 3).map(Number).map((valor) => {
          const canal = valor / 255;
          return canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const fundoDe = (elemento) => {
        let atual = elemento;
        while (atual) {
          const cor = getComputedStyle(atual).backgroundColor;
          const alfa = /rgba\([^)]*,\s*([\d.]+)\)/.exec(cor);
          if (cor && cor !== "transparent" && (!alfa || Number(alfa[1]) >= 0.9)) return cor;
          atual = atual.parentElement;
        }
        return "rgb(255, 255, 255)";
      };
      const alvos = document.querySelectorAll(".texto, .meta time, .contato-status, .contato-nome, .botao-resposta:not(:disabled), .separador span, #campo");
      const lista = [];
      for (const alvo of alvos) {
        const estilo = getComputedStyle(alvo);
        const a = luminancia(estilo.color);
        const b = luminancia(fundoDe(alvo));
        const [x, y] = [a, b].sort((m, n) => n - m);
        const razao = (x + 0.05) / (y + 0.05);
        if (razao < 4.5) lista.push(`${alvo.className || alvo.id}: ${razao.toFixed(2)}`);
      }
      return lista;
    });
    assert.deepEqual(falhas, []);
  });
});

test("Firefox e WebKit: abertura e conversa básica, quando disponíveis", async (contexto) => {
  const disponiveis = ["firefox", "webkit"].filter((nome) => navegadores[nome]);
  if (!disponiveis.length) {
    contexto.skip("Firefox e WebKit do Playwright não estão instalados");
    return;
  }
  for (const navegador of disponiveis) {
    await abrir(async (pagina) => {
      await digitar(pagina, "minha torneira está pingando");
      await verTexto(pagina, "Entendi: torneira pingando, serviço de hidráulica.");
      await tocar(pagina, "O quanto antes");
      await verTexto(pagina, "Vou procurar o horário mais cedo possível.");
    }, { navegador, http: true });
  }
});
