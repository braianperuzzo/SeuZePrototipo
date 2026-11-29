"use strict";

/*
 * Testes de navegação da v3 (seção 13.6) com Playwright e relógio controlado.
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
    esquema = "light", navegador = "chromium", movimento = "reduce", semArmazenamento = false,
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
  if (semArmazenamento) {
    await pagina.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("armazenamento bloqueado"); } });
    });
  }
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
  const alvo = typeof nome === "string" ? { name: nome, exact: true } : { name: nome };
  if (await barra.isVisible()) {
    await barra.getByRole("button", alvo).click();
  } else {
    await botao(pagina, "Abrir controles de demonstração").click();
    await pagina.locator("#demo-folha").getByRole("button", alvo).click();
  }
  await esperarRespostas(pagina);
}

async function cenario(pagina, titulo) {
  await controleDemo(pagina, "Cenários");
  await pagina.locator("#folha").getByRole("button", { name: new RegExp(`^${titulo}`) }).click();
  await esperarRespostas(pagina);
}

async function enviarCampo(pagina) {
  await pagina.locator("#campo").press("Enter");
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

async function verTextoEm(local, padrao) {
  const texto = await local.innerText();
  if (padrao instanceof RegExp) assert.match(texto, padrao);
  else assert.ok(texto.includes(padrao), `esperava "${padrao}"`);
}

function flow(pagina) {
  return pagina.locator("#flow");
}

async function abrirFlow(pagina, rotulo) {
  await botao(pagina, rotulo).last().click();
  await flow(pagina).locator(".flow-titulo").waitFor();
}

async function rodapeFlow(pagina, rotulo) {
  await flow(pagina).getByRole("button", { name: rotulo, exact: true }).click();
  await pagina.waitForTimeout(20);
  await esperarRespostas(pagina);
}

async function entrarComPin(pagina, pin) {
  await abrirFlow(pagina, "Entrar");
  await flow(pagina).getByLabel("PIN", { exact: true }).fill(pin);
  await rodapeFlow(pagina, "Entrar");
}

async function pedidos(pagina) {
  return pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.map((pedido) => ({ id: pedido.id, estado: pedido.estado, clienteId: pedido.clienteId, profissionalId: pedido.profissionalId })));
}

async function estadoDoPedido(pagina, profissionalId = "h4", clienteId = null) {
  const lista = await pedidos(pagina);
  const achado = lista.filter((item) => item.profissionalId === profissionalId && (!clienteId || item.clienteId === clienteId) && item.estado !== "completed").pop();
  return achado ? achado.estado : null;
}

const REFERENCIA = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro e queria amanhã à tarde.";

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
    assert.equal(await pagina.locator(".demo-flutuante").count(), 0);
  });
});

test("caminho rápido no celular: cadastro (abrir, fechar sem enviar, reabrir, concluir), aceite e confirmação", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await verTexto(pagina, "Oi! Eu sou o Seu Zé 👋");
    await verTexto(pagina, "Achei 3 encanadores para a torneira, no Centro, amanhã à tarde.");
    await verTexto(pagina, "Avaliações e valores simulados");
    await tocar(pagina, "Pedir à Lia");
    await verTexto(pagina, "Para pedir para a Lia, preciso criar sua conta. É uma tela só e já vem preenchida.");
    await abrirFlow(pagina, "Fazer cadastro");
    assert.equal(await pagina.evaluate(() => document.activeElement.id), "flow-titulo", "foco inicial no título");
    assert.equal(await flow(pagina).getByLabel("Nome").inputValue(), "Ana Souza");
    assert.equal(await flow(pagina).getByLabel("Região").inputValue(), "centro");
    const termos = flow(pagina).getByLabel("Li e aceito os termos e a privacidade da demonstração");
    assert.equal(await termos.isChecked(), false, "OptIn começa desmarcado");
    await rodapeFlow(pagina, "Criar conta e enviar pedido");
    assert.match(await flow(pagina).locator(".flow-erro:not([hidden])").first().innerText(), /Marque para continuar/);
    await termos.check();
    await flow(pagina).getByRole("button", { name: "Fechar" }).click();
    await pagina.locator("#flow-sair").getByRole("button", { name: "Sair" }).click();
    // O fechamento do Flow chega por eventos close assíncronos: espera o diálogo fechar antes de olhar a fila.
    await pagina.waitForFunction(() => !document.querySelector("#flow").open);
    await pagina.waitForTimeout(30);
    await esperarRespostas(pagina);
    await verTexto(pagina, "Sem isso eu não consigo mandar o pedido. Quando quiser, toque em Fazer cadastro.");
    assert.equal(await estadoDoPedido(pagina), "selected");
    await abrirFlow(pagina, "Fazer cadastro");
    await flow(pagina).getByLabel("Li e aceito os termos e a privacidade da demonstração").check();
    await rodapeFlow(pagina, "Criar conta e enviar pedido");
    await verTexto(pagina, "Cadastro enviado ✓");
    await verTexto(pagina, "Ana Souza · Centro");
    await verTexto(pagina, /Pronto, Ana\. Pedi para a Lia: amanhã às 15:00\. Nada fica reservado até ela aceitar e você confirmar\./);
    assert.equal(await estadoDoPedido(pagina), "pending");
    await controleDemo(pagina, "Simular resposta do profissional");
    await verTexto(pagina, /Posso confirmar\?/);
    await tocar(pagina, "Confirmar");
    await verTexto(pagina, /✅ Lia Nunes, amanhã às 15:00/);
    assert.equal(await estadoDoPedido(pagina), "reserved");
  }, { busca: QUARTA });
});

test("envio com sessão expirada pede o PIN e volta ao ponto exato", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Mariana com sessão expirada");
    await enviarCampo(pagina);
    await tocar(pagina, "Pedir à Lia");
    await verTexto(pagina, "Pra eu mandar o pedido para a Lia, confirme que é você. Leva poucos segundos.");
    assert.equal(await estadoDoPedido(pagina), "selected");
    await entrarComPin(pagina, "2580");
    await verTexto(pagina, "Acesso confirmado ✓");
    assert.doesNotMatch((await textos(pagina)).join(" "), /2580/, "o PIN não volta ao chat");
    assert.equal(await estadoDoPedido(pagina), "pending");
  });
});

test("PIN errado três vezes bloqueia; o painel desbloqueia; o PIN certo entra", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Mariana com sessão expirada");
    await enviarCampo(pagina);
    await tocar(pagina, "Pedir à Lia");
    await abrirFlow(pagina, "Entrar");
    const campo = flow(pagina).getByLabel("PIN", { exact: true });
    for (const [pin, erro] of [["1111", "PIN incorreto. Restam 2."], ["2222", "PIN incorreto. Restam 1."], ["3333", /Tente de novo às \d{2}:\d{2}\./]]) {
      await campo.fill(pin);
      await flow(pagina).getByRole("button", { name: "Entrar", exact: true }).click();
      await verTextoEm(flow(pagina), erro);
    }
    assert.equal(await flow(pagina).getByRole("button", { name: "Entrar", exact: true }).isDisabled(), true);
    await flow(pagina).getByRole("button", { name: "Fechar" }).click();
    if (await pagina.locator("#flow-sair").isVisible()) await pagina.locator("#flow-sair").getByRole("button", { name: "Sair" }).click();
    await esperarRespostas(pagina);
    await controleDemo(pagina, "Desbloquear PIN");
    await tocar(pagina, "Continuar").catch(() => {});
    await digitar(pagina, "quero a Lia");
    await entrarComPin(pagina, "2580");
    assert.equal(await estadoDoPedido(pagina), "pending");
  });
});

test("Minha conta, encerrar sessão e acessar de novo", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Cancelamento");
    await pagina.locator("#campo").fill("");
    await digitar(pagina, "minha conta");
    await abrirFlow(pagina, "Abrir minha conta");
    await flow(pagina).getByRole("button", { name: /Pedidos em andamento/ }).click();
    await verTextoEm(flow(pagina), /Torneira pingando · Lia Nunes/);
    await flow(pagina).getByRole("button", { name: "Voltar" }).first().click();
    await flow(pagina).getByRole("button", { name: /Histórico/ }).click();
    await verTextoEm(flow(pagina), /Torneira pingando · Joana Prado/);
    await verTextoEm(flow(pagina), /sem avaliação/);
    await flow(pagina).getByRole("button", { name: "Voltar" }).first().click();
    await flow(pagina).getByRole("button", { name: /Encerrar sessão/ }).click();
    await rodapeFlow(pagina, "Encerrar sessão");
    await verTexto(pagina, "Sessão encerrada ✓");
    await digitar(pagina, "Quero cancelar");
    await tocar(pagina, "Sim, cancelar");
    await verTexto(pagina, "Pra cancelar, confirme que é você. Leva poucos segundos.");
    await entrarComPin(pagina, "2580");
    await verTexto(pagina, /Pronto, cancelei o pedido com a Lia e o horário foi liberado/);
  });
});

test("retomada depois de recarregar em cada estado do pedido", async () => {
  await abrir(async (pagina) => {
    const casos = [
      ["Retomada depois de recarregar", null, /Seu pedido para a Lia \(torneira, amanhã às 15:00\) está esperando a resposta dela\./],
      ["Retomada depois de recarregar", async () => { await controleDemo(pagina, "Simular resposta do profissional"); }, /Posso confirmar\?/],
      ["Cancelamento", null, /Você tem serviço confirmado com a Lia amanhã às 15:00\./],
      ["Outro horário", async () => { await controleDemo(pagina, "Simular resposta do profissional"); }, /O Bento não consegue/],
    ];
    for (const [titulo, depois, padrao] of casos) {
      await cenario(pagina, titulo);
      if (depois) await depois();
      await pagina.reload();
      await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
      await esperarRespostas(pagina);
      await verTexto(pagina, "Nesta demonstração, as mensagens não ficam guardadas. O Seu Zé retomou seus pedidos.");
      await verTexto(pagina, padrao);
    }
    await controleDemo(pagina, "Expirar sessão agora");
    await pagina.reload();
    await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    await esperarRespostas(pagina);
    await verTexto(pagina, "Você tem 1 pedido em andamento. Confirme que é você para ver.");
    await entrarComPin(pagina, "2580");
    await verTexto(pagina, /não consegue/);
  }, { busca: QUARTA });
});

test("excluir meus dados e restaurar demonstração têm efeitos distintos", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Retomada depois de recarregar");
    await digitar(pagina, "meus dados");
    await abrirFlow(pagina, "Abrir minha conta");
    await flow(pagina).getByRole("button", { name: /Excluir meus dados/ }).click();
    await verTextoEm(flow(pagina), /cliente removido/);
    await flow(pagina).getByLabel("Entendi e quero excluir meus dados desta demonstração").check();
    await rodapeFlow(pagina, "Excluir meus dados");
    await verTexto(pagina, /apaguei sua conta, suas preferências e seu histórico/);
    const sessao = await pagina.evaluate(() => window.SeuZe.app.sessao());
    assert.equal(sessao.contas["conta-0002"], undefined);
    assert.ok(sessao.pedidos.some((pedido) => pedido.clienteRemovido && pedido.estado === "cancelled"));
    await controleDemo(pagina, "Restaurar demonstração");
    await pagina.locator("#confirmar").getByRole("button", { name: "Restaurar" }).click();
    await esperarRespostas(pagina);
    const depois = await pagina.evaluate(() => ({ chave: localStorage.getItem("seuze.v3"), pedidos: window.SeuZe.app.sessao().pedidos.filter((pedido) => pedido.clienteRemovido).length }));
    assert.equal(depois.pedidos, 0);
    assert.ok(depois.chave === null || !depois.chave.includes("clienteRemovido\":true"));
  });
});

test("profissional se cadastra, é aprovado e recebe pedido", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Profissional novo se cadastra");
    await enviarCampo(pagina);
    await verTexto(pagina, "Que bom! São 4 telas rápidas: serviços, regiões, horários e valor.");
    await abrirFlow(pagina, "Fazer cadastro");
    const f = flow(pagina);
    await f.getByLabel("Eletricidade").check();
    await f.getByLabel("tomadas").check();
    await rodapeFlow(pagina, "Continuar");
    await f.getByLabel("Centro").check();
    await rodapeFlow(pagina, "Continuar");
    for (const dia of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"]) await f.getByLabel(dia).check();
    await f.getByLabel("Manhã (8h às 12h)").check();
    await f.getByLabel("Tarde (13h às 18h)").check();
    await rodapeFlow(pagina, "Continuar");
    await f.getByLabel("Valor base (R$)").fill("150");
    await f.getByLabel(/Aceito a comissão de 15%/).check();
    await rodapeFlow(pagina, "Enviar cadastro");
    await verTexto(pagina, /Cadastro recebido, Carlos\./);
    await controleDemo(pagina, "Aprovar cadastro (simulado)");
    await verTexto(pagina, "Seu cadastro foi aprovado. A partir de agora você recebe pedidos compatíveis.");
    await controleDemo(pagina, /^Mariana Alves/);
    await digitar(pagina, "Minha tomada da cozinha não funciona, só nesse ponto, sexta de manhã, no Centro");
    await tocar(pagina, "Pedir ao Carlos");
    await controleDemo(pagina, /^Carlos Mendes/);
    await verTexto(pagina, "Novo pedido 🔧");
  }, { busca: QUARTA });
});

test("aceite do profissional com sessão expirada abre o acesso e aplica ao concluir", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Lia recebe pedido com sessão expirada");
    await tocar(pagina, "Aceitar");
    await verTexto(pagina, "Pra aceitar o pedido, confirme que é você. Leva poucos segundos.");
    assert.equal(await estadoDoPedido(pagina), "pending");
    await entrarComPin(pagina, "1357");
    assert.equal(await estadoDoPedido(pagina), "accepted");
  });
});

test("alteração de agenda com reserva mostra a consequência e não tira o serviço", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Mudança de agenda com reserva");
    await enviarCampo(pagina);
    await abrirFlow(pagina, "Abrir agenda");
    await flow(pagina).getByLabel("Quinta").uncheck();
    await rodapeFlow(pagina, "Revisar");
    await verTextoEm(flow(pagina), /Você tem serviço com Mariana amanhã às 15:00\. Esse horário continua marcado/);
    await rodapeFlow(pagina, "Salvar agenda");
    await verTexto(pagina, /Para tirar esse horário, remarque ou cancele esse serviço antes/);
    assert.equal(await estadoDoPedido(pagina), "reserved");
  });
});

test("foto antes da busca pede descrição; depois do envio vai para o profissional", async () => {
  await abrir(async (pagina) => {
    const enviarExemplo = async () => {
      await botao(pagina, "Anexar").click();
      await pagina.locator("#folha").getByRole("button", { name: "Galeria" }).click();
      await pagina.locator("#folha .foto-exemplo").first().click();
      await pagina.getByRole("button", { name: "Enviar foto" }).click();
      await esperarRespostas(pagina);
    };
    await enviarExemplo();
    await verTexto(pagina, "Recebi a foto. Para eu achar o profissional certo, me conta em uma frase o que está acontecendo.");
    await cenario(pagina, "Retomada depois de recarregar");
    await enviarExemplo();
    await verTexto(pagina, "Recebi a foto e mostrei para a Lia.");
    const sessao = await pagina.evaluate(() => window.SeuZe.app.sessao());
    assert.equal(sessao.pedidos.find((pedido) => pedido.estado === "pending").fotos, 1);
    assert.doesNotMatch(await pagina.evaluate(() => localStorage.getItem("seuze.v3")), /blob:|\.webp|data:image/, "imagem nunca é guardada");
  }, { busca: QUARTA });
});

for (const [largura, altura] of [[360, 640], [375, 812], [412, 915]]) {
  test(`faixa de demonstração sem sobreposição em ${largura} x ${altura}`, async () => {
    await abrir(async (pagina) => {
      await digitar(pagina, REFERENCIA);
      const faixa = await pagina.locator("#faixa-demo").boundingBox();
      assert.ok(faixa && Math.round(faixa.height) === 32, "faixa de 32 px");
      const botaoDemo = await pagina.locator(".faixa-demo-botao").boundingBox();
      assert.ok(botaoDemo.width >= 32 && botaoDemo.height >= 32);
      const fimFaixa = faixa.y + faixa.height - 0.5;
      const area = await pagina.locator("#mensagens").boundingBox();
      assert.ok(area.y >= fimFaixa, "a área de mensagens começa abaixo da faixa");
      for (const seletor of [".cabecalho", "#compositor"]) {
        const caixa = await pagina.locator(seletor).first().boundingBox();
        assert.ok(caixa.y >= fimFaixa, `${seletor} abaixo da faixa`);
      }
      // Balões, horários e tiques visíveis ficam dentro da área de mensagens, que já está abaixo da faixa.
      const visiveis = await pagina.evaluate(() => {
        const area = document.querySelector("#mensagens").getBoundingClientRect();
        return [...document.querySelectorAll("#mensagens .balao, #mensagens .meta, #mensagens .tiques")].map((item) => item.getBoundingClientRect())
          .filter((caixa) => caixa.height > 0 && caixa.bottom > area.top && caixa.top < area.bottom).map((caixa) => Math.max(caixa.top, area.top));
      });
      for (const topo of visiveis) assert.ok(topo >= fimFaixa, "nada visível intersecta a faixa");
      const total = await pagina.evaluate(() => document.documentElement.scrollHeight);
      assert.ok(total <= altura + 1, "a área do WhatsApp ocupa só a altura restante");
    }, { largura, altura, busca: QUARTA });
  });
}

test("todos os cenários carregam sem erro", async () => {
  await abrir(async (pagina) => {
    const titulos = await pagina.evaluate(() => window.SeuZe.cenarios.lista.map((item) => item.titulo));
    assert.equal(titulos.length, 18);
    for (const titulo of titulos) await cenario(pagina, titulo);
  }, { largura: 1280, altura: 860, busca: QUARTA });
});

for (const esquema of ["light", "dark"]) {
  test(`Flows e mensagem de opções no tema ${esquema === "light" ? "claro" : "escuro"}`, async () => {
    await abrir(async (pagina) => {
      await digitar(pagina, REFERENCIA);
      await tocar(pagina, "Pedir à Lia");
      await abrirFlow(pagina, "Fazer cadastro");
      const cores = await pagina.evaluate(() => {
        const estilo = getComputedStyle(document.querySelector(".flow-botao-principal"));
        return { fundo: getComputedStyle(document.querySelector("#flow")).backgroundColor, botao: estilo.backgroundColor };
      });
      if (esquema === "dark") assert.equal(cores.fundo, "rgb(17, 27, 33)");
      else assert.equal(cores.fundo, "rgb(255, 255, 255)");
      assert.notEqual(cores.botao, cores.fundo);
    }, { esquema, busca: QUARTA });
  });
}

test("sem localStorage, funciona em memória e avisa uma vez", async () => {
  await abrir(async (pagina) => {
    await pagina.waitForTimeout(50);
    assert.match(await pagina.locator("#aviso").innerText(), /Nesta demonstração, seus dados não serão lembrados neste navegador\./);
    await digitar(pagina, REFERENCIA);
    await verTexto(pagina, "Achei 3 encanadores");
  }, { busca: QUARTA, semArmazenamento: true });
});

test("outra aba: aviso e a página para de gravar", async () => {
  await abrir(async (pagina, contexto) => {
    await digitar(pagina, "Oi");
    const outra = await contexto.newPage();
    await outra.goto(pagina.url());
    await outra.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    await outra.locator("#campo").fill("Oi");
    await outra.locator("#campo").press("Enter");
    await pagina.waitForTimeout(100);
    assert.match(await pagina.locator("#aviso").innerText(), /Esta demonstração foi aberta em outra aba\. Recarregue para continuar\./);
    await outra.close();
  }, { http: true });
});

test("localização concedida: só a precisão aparece e nada de coordenadas", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "minha torneira está pingando");
    assert.deepEqual(await pagina.evaluate(() => window.__permissoes), [], "nenhum pedido antes do toque");
    await botao(pagina, "Enviar localização").last().click();
    await pagina.locator("#folha").getByRole("button", { name: /Enviar sua localização atual/ }).click();
    await pagina.waitForFunction(() => document.querySelectorAll(".balao-localizacao").length > 0);
    await esperarRespostas(pagina);
    await verTexto(pagina, /Precisão de cerca de 25 m/);
    const html = await pagina.content();
    assert.doesNotMatch(html, /-23[.,]5|-46[.,]6/, "coordenadas não aparecem no DOM");
    assert.doesNotMatch(await pagina.evaluate(() => localStorage.getItem("seuze.v3") || ""), /-23[.,]5|-46[.,]6|latitude|longitude/);
    assert.deepEqual(await pagina.evaluate(() => window.__permissoes), ["geolocalizacao"]);
    await escolherNaLista(pagina, "Ver regiões", /Zona Norte/);
    await controleDemo(pagina, "Reiniciar interface");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.temPosicao()), false, "coordenadas apagadas");
  }, { http: true, permissoes: ["geolocation"], geolocalizacao: { latitude: -23.55, longitude: -46.63, accuracy: 25 } });
});

test("perfil comercial e lista de conversas com a prévia do pedido", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Retomada depois de recarregar");
    await botao(pagina, "Dados de Seu Zé").click();
    const perfil = pagina.locator("#perfil");
    await verTextoEm(perfil, "Nesta demonstração, seus dados fictícios ficam guardados só neste navegador e podem ser apagados a qualquer momento em Minha conta.");
    assert.doesNotMatch(await perfil.innerText(), /@|https?:/);
    await perfil.getByRole("button", { name: "Voltar à conversa" }).click();
    await pagina.reload();
    await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    await esperarRespostas(pagina);
    await pagina.evaluate(() => window.SeuZe.app.sessao());
    await controleDemo(pagina, "Reiniciar interface");
    await botao(pagina, "Voltar para as conversas").click();
    assert.match(await pagina.getByRole("button", { name: /^Seu Zé\./ }).innerText(), /Pedido aguardando a Lia/);
  }, { busca: QUARTA });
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

test("tiques em três estágios, digitando antes da primeira mensagem do lote", async () => {
  await abrir(async (pagina) => {
    await pagina.locator("#campo").fill(REFERENCIA);
    await pagina.locator("#campo").press("Enter");
    const tiques = () => pagina.locator("#mensagens .linha-saida .tiques").last();
    assert.equal(await tiques().getAttribute("aria-label"), "enviada");
    await pagina.clock.runFor(320);
    assert.equal(await tiques().getAttribute("aria-label"), "entregue");
    await pagina.clock.runFor(150);
    assert.equal(await tiques().getAttribute("aria-label"), "lida");
    assert.equal(await pagina.locator("#contato-status").innerText(), "digitando…");
    assert.equal(await pagina.locator("#mensagens .linha-entrada").count(), 0, "resposta só depois do digitando");
    await pagina.clock.runFor(800);
    assert.equal(await pagina.locator("#mensagens .linha-entrada").count(), 1, "primeira resposta em menos de 2 s");
    assert.equal(await pagina.locator("#contato-status").innerText(), "Conta comercial", "sem novo digitando no mesmo lote");
    await pagina.clock.runFor(400);
    assert.equal(await pagina.locator("#mensagens .linha-entrada").count(), 2);
  }, { movimento: "no-preference", busca: QUARTA });
});

test("fila: o campo aceita texto enquanto o Seu Zé responde", async () => {
  await abrir(async (pagina) => {
    await pagina.locator("#campo").fill("Oi");
    await pagina.locator("#campo").press("Enter");
    await pagina.locator("#campo").fill("minha torneira está pingando");
    await pagina.locator("#campo").press("Enter");
    assert.equal(await pagina.locator("#mensagens .linha-saida").count(), 2);
    await esperarRespostas(pagina);
    assert.ok(await pagina.locator("#mensagens .linha-entrada").count() >= 2);
  });
});

test("rolagem: longe do fim aparece o botão de ir para o fim com contador", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await pagina.locator("#campo").fill("Quanto custa?");
    await pagina.locator("#campo").press("Enter");
    await pagina.evaluate(() => { document.querySelector("#mensagens").scrollTop = 0; });
    await esperarRespostas(pagina);
    const irFim = pagina.locator(".ir-fim");
    assert.ok(await irFim.isVisible(), "botão de ir para o fim visível");
    assert.equal(await pagina.locator("#ir-fim-contador").innerText(), "1");
    await irFim.click();
    assert.equal(await irFim.isVisible(), false);
  }, { altura: 640, busca: QUARTA });
});

test("navegação só por teclado; B14: menu fecha com Esc depois de seta para baixo", async () => {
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
    await verTexto(pagina, /escorrendo sem parar|bairro/);
    await botao(pagina, "Emojis").focus();
    await pagina.keyboard.press("Enter");
    assert.ok(await folha.isVisible());
    await pagina.keyboard.press("Escape");
    assert.equal(await folha.isVisible(), false);
    assert.equal(await pagina.evaluate(() => document.activeElement.getAttribute("aria-label")), "Emojis", "foco devolvido ao controle de origem");
    await botao(pagina, "Mais opções").focus();
    await pagina.keyboard.press("Enter");
    await pagina.keyboard.press("ArrowDown");
    await pagina.keyboard.press("ArrowDown");
    await pagina.keyboard.press("Escape");
    assert.equal(await pagina.getByRole("menu").isVisible(), false, "menu fecha com Esc depois das setas");
    assert.equal(await pagina.evaluate(() => document.activeElement.getAttribute("aria-label")), "Mais opções");
    const log = pagina.locator("#mensagens");
    assert.equal(await log.getAttribute("role"), "log");
    assert.equal(await log.getAttribute("aria-live"), "polite");
  });
});

for (const [largura, altura] of [[320, 640], [375, 812], [430, 932], [1280, 860]]) {
  test(`layout em ${largura} px: sem rolagem horizontal, alvos de toque e última mensagem visível`, async () => {
    await abrir(async (pagina) => {
      await digitar(pagina, REFERENCIA);
      const medidas = await pagina.evaluate(() => ({ largura: document.documentElement.clientWidth, conteudo: document.documentElement.scrollWidth }));
      assert.ok(medidas.conteudo <= medidas.largura, "sem rolagem horizontal");
      const moldura = await pagina.locator("#moldura").boundingBox();
      if (largura >= 720) assert.ok(moldura.width <= 480 && moldura.x > 0, "moldura centralizada até 480 px");
      else assert.equal(Math.round(moldura.width), largura);
      const pequenos = await pagina.evaluate(() => [...document.querySelectorAll("button")].filter((item) => {
        const caixa = item.getBoundingClientRect();
        const minimo = item.classList.contains("faixa-demo-botao") ? 31.5 : 43.5;
        return caixa.width > 0 && caixa.height > 0 && (caixa.height < minimo || caixa.width < minimo);
      }).map((item) => item.getAttribute("aria-label") || item.textContent.trim()));
      assert.deepEqual(pequenos, [], "alvos de toque");
      const ultima = pagina.locator("#mensagens .linha").last();
      const caixa = await ultima.boundingBox();
      const area = await pagina.locator("#mensagens").boundingBox();
      assert.ok(caixa.y + caixa.height <= area.y + area.height + 2, "última mensagem visível");
      assert.ok(await pagina.locator("#campo").isVisible());
    }, { largura, altura, busca: QUARTA });
  });
}

test("opções e saudação cabem juntas em 375 x 812 sem rolar o conteúdo das opções", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await pagina.evaluate(() => { const area = document.querySelector("#mensagens"); area.scrollTop = area.scrollHeight; });
    const area = await pagina.locator("#mensagens").boundingBox();
    const saudacao = await pagina.locator("#mensagens .linha-entrada").nth(0).boundingBox();
    const opcoes = await pagina.locator("#mensagens .linha-entrada").nth(1).boundingBox();
    assert.ok(opcoes.height <= area.height, `opções (${Math.round(opcoes.height)} px) cabem na área (${Math.round(area.height)} px)`);
    assert.ok(saudacao.height + opcoes.height <= area.height + 8, "saudação e opções cabem juntas");
  }, { busca: QUARTA });
});

test("abre por subdiretório HTTP com caminhos relativos e mostra a versão local", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    await verTexto(pagina, "Oi! Eu sou o Seu Zé");
    const avatar = await pagina.locator(".avatar-cabecalho").evaluate((imagem) => imagem.naturalWidth);
    assert.ok(avatar > 0, "avatar carregado");
    assert.match(await pagina.locator("#demo-barra .demo-versao").innerText(), /Versão local/);
  }, { http: true, largura: 1280, altura: 860 });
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

test("contraste AA no tema claro, com opções e aviso de sistema", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Retomada depois de recarregar");
    await digitar(pagina, "o mais barato");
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
      const alvos = document.querySelectorAll(".texto, .meta time, .contato-status, .contato-nome, .botao-resposta:not(:disabled), .separador span, #campo, .aviso-sistema, .template-rodape, .faixa-demo-texto");
      const lista = [];
      for (const alvo of alvos) {
        const a = luminancia(getComputedStyle(alvo).color);
        const b = luminancia(fundoDe(alvo));
        const [x, y] = [a, b].sort((m, n) => n - m);
        const razao = (x + 0.05) / (y + 0.05);
        if (razao < 4.5) lista.push(`${alvo.className || alvo.id}: ${razao.toFixed(2)}`);
      }
      return lista;
    });
    assert.deepEqual(falhas, []);
  }, { busca: QUARTA });
});

test("Firefox e WebKit: abertura e caminho rápido, quando disponíveis", async (contexto) => {
  const disponiveis = ["firefox", "webkit"].filter((nome) => navegadores[nome]);
  if (!disponiveis.length) {
    contexto.skip("Firefox e WebKit do Playwright não estão instalados");
    return;
  }
  for (const navegador of disponiveis) {
    await abrir(async (pagina) => {
      await digitar(pagina, REFERENCIA);
      await verTexto(pagina, "Achei 3 encanadores");
      await tocar(pagina, "Pedir à Lia");
      await abrirFlow(pagina, "Fazer cadastro");
      await flow(pagina).getByLabel("Li e aceito os termos e a privacidade da demonstração").check();
      await rodapeFlow(pagina, "Criar conta e enviar pedido");
      await verTexto(pagina, "Cadastro enviado ✓");
    }, { navegador, http: true, busca: QUARTA });
  }
});
