"use strict";

/*
 * Testes de navegação (v3, seção 13.6, ajustados à v4, seção 14.4) com
 * Playwright e relógio controlado.
 * Execução: node --test tests/browser/navegacao.test.js
 */
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { createServer } = require("node:http");
const { extname, join, resolve, sep } = require("node:path");
const { after, before, test } = require("node:test");
const { pathToFileURL } = require("node:url");
const demo = require("../../SeuZeValidacaoV2/lib/demo.cjs");
const playwright = require("playwright");

const publico = resolve(__dirname, "../../public");
const urlArquivo = pathToFileURL(resolve(publico, "index.html")).href;
const prefixo = "/prototipo/";
const tipos = new Map([
  [".html", "text/html; charset=utf-8"], [".css", "text/css; charset=utf-8"], [".js", "text/javascript; charset=utf-8"],
  [".svg", "image/svg+xml"], [".webp", "image/webp"], [".png", "image/png"], [".jpg", "image/jpeg"], [".woff2", "font/woff2"],
]);
const QUARTA = "?relogio=2026-12-02T10:00";

const navegadores = {};
const falhasDeMotor = {};
let servidor;
let urlHttp;

before(async () => {
  for (const nome of ["chromium", "firefox", "webkit"]) {
    try {
      const executablePath = nome === "chromium" ? process.env.SEUZE_CHROMIUM_EXECUTAVEL : undefined;
      navegadores[nome] = await playwright[nome].launch({ timeout: 15000, executablePath });
    } catch (erro) {
      falhasDeMotor[nome] = erro.message;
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
    permissions: permissoes, geolocation: geolocalizacao, acceptDownloads: true,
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
  if (opcoes.preparar) await pagina.addInitScript(opcoes.preparar);
  if (semArmazenamento) {
    // V5: o armazenamento é IndexedDB; bloqueado, o protótipo funciona só em memória.
    await pagina.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { get() { throw new Error("armazenamento bloqueado"); } });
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

async function registrarContestacao(pagina) {
  await tocar(pagina, "Tem algo errado");
  await tocar(pagina, "Contestar valor");
  const flow = pagina.locator("#flow");
  await flow.getByLabel("Motivo", { exact: true }).selectOption("diferente");
  await flow.getByRole("button", { name: "Registrar", exact: true }).click();
  await pagina.clock.runFor(500);
  await esperarRespostas(pagina);
}

async function justificarComposicao(pagina) {
  await controleDemo(pagina, /^Lia Nunes/);
  await tocar(pagina, "Justificar valor");
  await tocar(pagina, "Abrir revisão");
  const flow = pagina.locator("#flow");
  await flow.getByLabel("Justificativa").selectOption("escopo");
  await tocar(pagina, "Conferir revisão");
  await tocar(pagina, "Enviar revisão");
  await esperarRespostas(pagina);
  await controleDemo(pagina, "Cliente");
}

async function escolherNaLista(pagina, rotulo, linha) {
  await botao(pagina, rotulo).last().click();
  const folha = pagina.locator("#folha");
  await folha.getByRole("radio", { name: linha, exact: typeof linha === "string" }).first().check();
  await folha.getByRole("button", { name: "Enviar" }).click();
  await esperarRespostas(pagina);
}

// v4 (seção 6): os controles ficam no painel Demo; os de teste, no grupo Avançado recolhido.
function painel(pagina) {
  return pagina.locator("#demo-painel");
}

async function abrirPainel(pagina) {
  if (!(await painel(pagina).isVisible())) await pagina.locator("#barra-demo-abrir").click();
  await painel(pagina).waitFor();
}

async function fecharPainel(pagina) {
  if (await painel(pagina).isVisible()) await painel(pagina).getByRole("button", { name: "Fechar controles de demonstração" }).click();
}

const botaoNoPainel = demo.botao;

async function controleDemo(pagina, nome) {
  if (nome instanceof RegExp) await demo.perfil(pagina, nome);
  else await (await demo.botao(pagina, nome)).click();
  await esperarRespostas(pagina);
  await fecharPainel(pagina);
}

async function cenario(pagina, titulo) {
  await demo.cenario(pagina, titulo);
  await esperarRespostas(pagina);
  await fecharPainel(pagina);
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

async function pagarSinal(pagina, meio = "Pagar com Pix", pedidoId = null) {
  const id = pedidoId || await pagina.evaluate(() => window.SeuZe.app.sessao().atualId);
  const estado = () => pagina.evaluate((id) => window.SeuZe.app.sessao().pedidos.find((p) => p.id === id)?.estado, id);
  assert.equal(await estado(), "accepted");
  await tocar(pagina, "Ver pagamento");
  await verTextoEm(pagina.locator("#folha"), "Sinal da reserva");
  await tocar(pagina, meio);
  await pagina.evaluate(() => window.SeuZe.app.gravado());
  await pagina.clock.runFor(3000);
  await esperarRespostas(pagina);
  assert.equal(await estado(), "reserved");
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
  // V5: com senha, a conclusão espera a derivação (PBKDF2) antes de fechar o Flow.
  await pagina.waitForFunction(() => {
    const botaoFlow = document.querySelector("#flow .flow-botao-principal");
    return !document.querySelector("#flow").open || !botaoFlow || botaoFlow.getAttribute("aria-busy") !== "true";
  }, null, { timeout: 15000 });
  await pagina.waitForTimeout(20);
  await esperarRespostas(pagina);
}

/*
 * V5 (D5): senha criada no próprio teste automatizado, só para o servidor
 * local dos testes. Não é credencial de avaliação nem vale fora daqui.
 */
const SENHA_TESTE = "Vento leve sobre a serra! 2026";
const SENHA_RECUPERADA = "Fogueira azul na praia! 2027";

async function preencherAcessoNovo(pagina, email = "bruno.teste@exemplo.test") {
  const f = flow(pagina);
  await f.getByLabel("E-mail", { exact: true }).fill(email);
  await f.getByLabel("Senha", { exact: true }).fill(SENHA_TESTE);
  await f.getByLabel("Confirme a senha", { exact: true }).fill(SENHA_TESTE);
}

// O código de recuperação aparece uma vez, numa folha própria; o teste confere o formato e fecha.
async function fecharCodigo(pagina) {
  const folha = pagina.locator("#confirmar");
  await folha.locator(".dialogo-codigo").waitFor({ timeout: 15000 });
  const codigo = await folha.locator(".dialogo-codigo").innerText();
  assert.match(codigo, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}$/);
  await folha.getByRole("button", { name: "Anotei" }).click();
  await esperarRespostas(pagina);
  return codigo;
}

async function cadastrarCliente(pagina, email) {
  await abrirFlow(pagina, "Fazer cadastro");
  await preencherAcessoNovo(pagina, email);
  await flow(pagina).getByLabel("Li e aceito os termos e a privacidade").check();
  await rodapeFlow(pagina, "Criar conta e enviar pedido");
  return fecharCodigo(pagina);
}

async function entrarComSenha(pagina, senha = SENHA_TESTE) {
  await abrirFlow(pagina, "Entrar");
  await flow(pagina).getByLabel("Senha", { exact: true }).fill(senha);
  await rodapeFlow(pagina, "Entrar");
}

// Conta de fábrica sem senha (D5): o Flow avisa e o coordenador restaura o acesso nos controles.
async function restaurarAcesso(pagina) {
  await abrirFlow(pagina, "Entrar");
  await verTextoEm(flow(pagina), /ainda não tem senha/);
  await flow(pagina).getByRole("button", { name: "Fechar" }).click();
  if (await pagina.locator("#flow-sair").isVisible()) await pagina.locator("#flow-sair").getByRole("button", { name: "Sair" }).click();
  await pagina.waitForFunction(() => !document.querySelector("#flow").open);
  await esperarRespostas(pagina);
  await controleDemo(pagina, "Restaurar acesso");
}

// Conteúdo guardado no IndexedDB (todas as rodadas), como texto, para conferir o que nunca é gravado.
async function guardado(pagina) {
  await pagina.evaluate(() => window.SeuZe.app.gravado());
  return pagina.evaluate(() => new Promise((ok) => {
    const pedido = indexedDB.open("seuze");
    pedido.onerror = () => ok("");
    pedido.onsuccess = () => {
      try {
        const leitura = pedido.result.transaction("rodadas").objectStore("rodadas").getAll();
        leitura.onsuccess = () => ok(JSON.stringify(leitura.result));
        leitura.onerror = () => ok("");
      } catch {
        ok("");
      }
    };
  }));
}

async function recarregar(pagina) {
  await pagina.evaluate(() => window.SeuZe.app.gravado());
  await pagina.reload();
  await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
}

async function pedidos(pagina) {
  return pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.map((pedido) => ({ id: pedido.id, estado: pedido.estado, clienteId: pedido.clienteId, profissionalId: pedido.profissionalId })));
}

async function estadoDoPedido(pagina, profissionalId = "h4", clienteId = null) {
  const lista = await pedidos(pagina);
  const achado = lista.filter((item) => item.profissionalId === profissionalId && (!clienteId || item.clienteId === clienteId) && item.estado !== "completed").pop();
  return achado ? achado.estado : null;
}

const REFERENCIA = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro de Caxias do Sul e queria amanhã à tarde.";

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
    await verTexto(pagina, "Achei 3 encanadores para a torneira, no Centro de Caxias do Sul, amanhã à tarde.");
    assert.equal(await pagina.locator("#mensagens .nota-simulado").count(), 0);
    assert.equal(await pagina.locator("#mensagens .template-rodape").filter({ hasText: "simulados" }).count(), 0);
    await tocar(pagina, "Pedir à Lia");
    await verTexto(pagina, "Para pedir para a Lia, preciso criar sua conta. É uma tela só e já vem preenchida.");
    await abrirFlow(pagina, "Fazer cadastro");
    assert.equal(await pagina.evaluate(() => document.activeElement.id), "flow-titulo", "foco inicial no título");
    assert.equal(await flow(pagina).getByLabel("Nome", { exact: true }).inputValue(), "Bruno Lima");
    assert.equal(await flow(pagina).getByLabel("Cidade", { exact: true }).inputValue(), "4305108");
    assert.equal(await flow(pagina).getByLabel("Senha", { exact: true }).getAttribute("type"), "password", "senha oculta por padrão");
    await preencherAcessoNovo(pagina);
    const termos = flow(pagina).getByLabel("Li e aceito os termos e a privacidade");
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
    // Fechar sem enviar não guarda a senha digitada: preenche de novo.
    await preencherAcessoNovo(pagina);
    await flow(pagina).getByLabel("Li e aceito os termos e a privacidade").check();
    await rodapeFlow(pagina, "Criar conta e enviar pedido");
    await fecharCodigo(pagina);
    await verTexto(pagina, "Cadastro enviado ✓");
    await verTexto(pagina, "Bruno Lima · Caxias do Sul");
    const gravadoAgora = await guardado(pagina);
    assert.ok(!gravadoAgora.includes(SENHA_TESTE), "a senha nunca é guardada");
    await verTexto(pagina, /Pronto, Bruno\. Pedi para a Lia: amanhã às 15:00\. Vou te avisar quando ela responder\./);
    assert.equal(await estadoDoPedido(pagina), "pending");
    assert.equal(await pagina.getByRole("button", { name: "Fazer cadastro" }).last().isDisabled(), true, "C9: botão do Flow concluído fica marcado como usado");
    await controleDemo(pagina, "Continuar conversa");
    await verTexto(pagina, /Estimativa de mão de obra: R\$ 190,00/);
    await tocar(pagina, "Seguir com a reserva");
    await pagarSinal(pagina, "Pagar com cartão à vista");
    await verTexto(pagina, /✅ Lia Nunes, amanhã às 15:00/);
    assert.equal(await estadoDoPedido(pagina), "reserved");
  }, { busca: QUARTA });
});

// V5 (D5): o PIN da V4 deu lugar a e-mail e senha; o teste usa uma conta criada no próprio teste.
test("envio com sessão expirada pede e-mail e senha e volta ao ponto exato", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await tocar(pagina, "Pedir à Lia");
    await cadastrarCliente(pagina);
    await controleDemo(pagina, "Expirar sessão agora");
    await digitar(pagina, "Minha descarga não para, sexta à tarde, no Centro de Caxias do Sul");
    await tocar(pagina, "Pedir à Joana");
    await verTexto(pagina, "Pra eu mandar o pedido para a Joana, confirme que é você. Leva poucos segundos.");
    assert.equal(await estadoDoPedido(pagina, "h2"), "selected");
    await abrirFlow(pagina, "Entrar");
    assert.equal(await flow(pagina).getByLabel("E-mail", { exact: true }).inputValue(), "bruno.teste@exemplo.test");
    await flow(pagina).getByLabel("Senha", { exact: true }).fill(SENHA_TESTE);
    await rodapeFlow(pagina, "Entrar");
    await verTexto(pagina, "Acesso confirmado ✓");
    assert.doesNotMatch((await textos(pagina)).join(" "), new RegExp(SENHA_TESTE), "a senha não volta ao chat");
    assert.equal(await estadoDoPedido(pagina, "h2"), "pending");
  }, { busca: QUARTA });
});

test("senha errada cinco vezes bloqueia; o painel desbloqueia; a senha certa entra", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await tocar(pagina, "Pedir à Lia");
    await cadastrarCliente(pagina);
    await controleDemo(pagina, "Expirar sessão agora");
    await digitar(pagina, "Minha descarga não para, sexta à tarde, no Centro de Caxias do Sul");
    await tocar(pagina, "Pedir à Joana");
    await abrirFlow(pagina, "Entrar");
    const campo = flow(pagina).getByLabel("Senha", { exact: true });
    const erros = ["E-mail ou senha incorretos", "E-mail ou senha incorretos", "E-mail ou senha incorretos", "E-mail ou senha incorretos", /Tente de novo às \d{2}:\d{2}\./];
    for (const [indice, erro] of erros.entries()) {
      await campo.fill(`errada20${indice}x`);
      await flow(pagina).getByRole("button", { name: "Entrar", exact: true }).click();
      // A senha vira verificador antes de conferir: espera o botão sair do estado ocupado.
      await pagina.waitForFunction(() => document.querySelector("#flow .flow-botao-principal").getAttribute("aria-busy") !== "true");
      await verTextoEm(flow(pagina), erro);
    }
    assert.equal(await flow(pagina).getByRole("button", { name: "Entrar", exact: true }).isDisabled(), true);
    await flow(pagina).getByRole("button", { name: "Fechar" }).click();
    if (await pagina.locator("#flow-sair").isVisible()) await pagina.locator("#flow-sair").getByRole("button", { name: "Sair" }).click();
    await esperarRespostas(pagina);
    await controleDemo(pagina, "Desbloquear acesso");
    await tocar(pagina, "Continuar").catch(() => {});
    await digitar(pagina, "quero a Joana");
    await entrarComSenha(pagina);
    assert.equal(await estadoDoPedido(pagina, "h2"), "pending");
  }, { busca: QUARTA });
});

test("política de senha no cadastro, visualização, alteração e acesso com a senha nova", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await verTexto(pagina, "Achei 3 encanadores");
    await tocar(pagina, "Pedir à Lia");
    await abrirFlow(pagina, "Fazer cadastro");
    const f = flow(pagina);
    const senha = f.getByLabel("Senha", { exact: true });
    assert.equal(await senha.getAttribute("type"), "password");
    assert.equal(await senha.getAttribute("autocomplete"), "new-password");
    assert.equal(await senha.getAttribute("maxlength"), null);
    assert.equal(await senha.getAttribute("readonly"), null);

    await senha.fill("curta1");
    await senha.blur();
    await verTextoEm(f, "Use 15 caracteres ou mais");
    await senha.fill("passwordpassword");
    await senha.blur();
    await verTextoEm(f, "Escolha uma senha menos comum");
    await senha.fill("123456789012345");
    await senha.blur();
    await verTextoEm(f, "Evite sequências previsíveis");
    await senha.fill(" ".repeat(15));
    await senha.blur();
    await verTextoEm(f, "Evite sequências previsíveis");
    await senha.fill("BrunoLima20262026");
    await senha.blur();
    await verTextoEm(f, "Não use dados da sua conta");
    await senha.fill("a".repeat(129));
    await senha.blur();
    await verTextoEm(f, "Use até 128 caracteres");
    const astral = Array.from({ length: 128 }, (_, indice) => String.fromCodePoint(0x1f300 + indice)).join("");
    await senha.fill(astral);
    assert.equal(await senha.inputValue(), astral);

    await senha.fill(SENHA_TESTE);
    await f.getByRole("button", { name: "Mostrar senha", exact: true }).click();
    assert.equal(await senha.getAttribute("type"), "text");
    await f.getByRole("button", { name: "Ocultar senha", exact: true }).click();
    assert.equal(await senha.getAttribute("type"), "password");
    assert.equal(await senha.getAttribute("autocomplete"), "new-password");
    await f.getByLabel("E-mail", { exact: true }).fill("bruno.teste@exemplo.test");
    await f.getByLabel("Confirme a senha", { exact: true }).fill(SENHA_TESTE);
    await f.getByLabel("Li e aceito os termos e a privacidade").check();
    await rodapeFlow(pagina, "Criar conta e enviar pedido");
    await fecharCodigo(pagina);

    await digitar(pagina, "minha conta");
    await abrirFlow(pagina, "Abrir minha conta");
    await f.getByRole("button", { name: "Alterar senha", exact: true }).click();
    const atual = f.getByLabel("Senha atual", { exact: true });
    const nova = f.getByLabel("Nova senha", { exact: true });
    assert.equal(await atual.getAttribute("autocomplete"), "current-password");
    assert.equal(await nova.getAttribute("autocomplete"), "new-password");
    await atual.fill(SENHA_TESTE);
    await nova.fill(SENHA_RECUPERADA);
    await f.getByLabel("Confirme a senha", { exact: true }).fill(SENHA_RECUPERADA);
    await rodapeFlow(pagina, "Salvar nova senha");
    await verTexto(pagina, "Senha alterada ✓");

    const persistido = await guardado(pagina);
    assert.ok(!persistido.includes(SENHA_TESTE));
    assert.ok(!persistido.includes(SENHA_RECUPERADA));
    await controleDemo(pagina, "Expirar sessão agora");
    await digitar(pagina, "minha conta");
    await abrirFlow(pagina, "Entrar");
    await f.getByLabel("Senha", { exact: true }).fill(SENHA_RECUPERADA);
    await rodapeFlow(pagina, "Entrar");
    await verTexto(pagina, "Acesso confirmado ✓");
  }, { busca: QUARTA });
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
    await restaurarAcesso(pagina);
    await verTexto(pagina, /Pronto, cancelei o pedido com a Lia e o horário foi liberado/);
  });
});

test("retomada depois de recarregar em cada estado do pedido", async () => {
  await abrir(async (pagina) => {
    const casos = [
      ["Retomada depois de recarregar", null, /Seu pedido para a Lia \(torneira, amanhã às 15:00\) está esperando a resposta dela\./],
      ["Retomada depois de recarregar", async () => { await controleDemo(pagina, "Continuar conversa"); }, /Estimativa de mão de obra: R\$ 190,00/],
      ["Cancelamento", null, /Você tem serviço confirmado com a Lia amanhã às 15:00\./],
      ["Outro horário", async () => { await controleDemo(pagina, "Continuar conversa"); }, /O Bento não consegue/],
    ];
    for (const [titulo, depois, padrao] of casos) {
      await cenario(pagina, titulo);
      if (depois) await depois();
      await recarregar(pagina);
      await esperarRespostas(pagina);
      await verTexto(pagina, "As mensagens não ficam guardadas neste navegador. Retomei seus pedidos.");
      await verTexto(pagina, padrao);
    }
    await controleDemo(pagina, "Expirar sessão agora");
    await recarregar(pagina);
    await esperarRespostas(pagina);
    await verTexto(pagina, "Você tem 1 pedido em andamento. Confirme que é você para ver.");
    await restaurarAcesso(pagina);
    await verTexto(pagina, /não consegue/);
  }, { busca: QUARTA });
});

test("retoma proposta e pagamento nas conversas após recarregar", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Profissional com pedido recebido");
    await digitar(pagina, "ofereço 155 na quinta às 16h");
    await tocar(pagina, "Enviar proposta");
    await verTexto(pagina, /Mandei sua proposta.*155.*16:00/);
    await controleDemo(pagina, /^Joana Prado/);
    await recarregar(pagina);
    await esperarRespostas(pagina);
    await tocar(pagina, "Aceitar R$ 155");
    await controleDemo(pagina, /^Mariana Alves/);
    await tocar(pagina, "Seguir com a reserva");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.find(p => p.estado === "reserved").vaga.hora), "16:00");

    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await recarregar(pagina);
    await esperarRespostas(pagina);
    await tocar(pagina, "Está certo");
    await recarregar(pagina);
    await esperarRespostas(pagina);
    await tocar(pagina, "Ver pagamento");
    await verTextoEm(pagina.locator("#folha"), "Pagamento de teste. Nenhum dinheiro será movimentado.");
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
    const depois = { chave: await guardado(pagina), pedidos: await pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.filter((pedido) => pedido.clienteRemovido).length) };
    assert.equal(depois.pedidos, 0);
    assert.ok(!depois.chave.includes("clienteRemovido\":true"));
  });
});

test("profissional se cadastra, é aprovado e recebe pedido", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Profissional novo se cadastra");
    await enviarCampo(pagina);
    await verTexto(pagina, "Que bom! São 4 telas rápidas: seus dados, o que você faz, onde e quando, e valor.");
    await abrirFlow(pagina, "Fazer cadastro");
    const f = flow(pagina);
    // V5: primeira tela com nome (pré-preenchido), e-mail e senha da demonstração.
    assert.equal(await f.getByLabel("Nome", { exact: true }).inputValue(), "Carlos Mendes");
    await preencherAcessoNovo(pagina, "carlos.ficticio@exemplo.com");
    await rodapeFlow(pagina, "Continuar");
    await f.getByLabel("Eletricidade").check();
    await f.getByLabel("tomadas").check();
    await rodapeFlow(pagina, "Continuar");
    await f.getByLabel("Região", { exact: true }).selectOption({ label: "Caxias do Sul e Serra Gaúcha" });
    await f.getByLabel("Caxias do Sul").check();
    for (const dia of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"]) await f.getByLabel(dia).check();
    await f.getByLabel("Manhã (8h às 12h)").check();
    await f.getByLabel("Tarde (13h às 18h)").check();
    await rodapeFlow(pagina, "Continuar");
    await f.getByLabel("Valor base (R$)").fill("150");
    await f.getByLabel(/Aceito a comissão de 15%/).check();
    await rodapeFlow(pagina, "Enviar cadastro");
    await fecharCodigo(pagina);
    await verTexto(pagina, /Cadastro recebido, Carlos\./);
    await controleDemo(pagina, "Aprovar cadastro");
    await verTexto(pagina, /Equipe ZeTech\s*Oi, Carlos! Conferimos seus dados e seu cadastro foi aprovado/);
    await controleDemo(pagina, /^Mariana Alves/);
    await digitar(pagina, "Minha tomada da cozinha não funciona, só nesse ponto, sexta de manhã, no Centro");
    await tocar(pagina, "Pedir ao Carlos");
    await controleDemo(pagina, /^Carlos Mendes/);
    await verTexto(pagina, "Novo pedido de Mariana 🔧");
    // V5 (D5): o e-mail fictício é o login e fica guardado; a senha nunca.
    assert.doesNotMatch(await guardado(pagina), new RegExp(SENHA_TESTE), "a senha nunca é guardada");
  }, { busca: QUARTA });
});

for (const largura of [375, 1280]) {
  test(`V6-04 cadastro livre em ${largura}px, retomada e aprovação`, async () => {
    await abrir(async (pagina) => {
      const f = flow(pagina);
      const nome = "Rafael Exemplo";
      const email = "rafael.cadastrado@exemplo.test";
      async function conferirVisual(etapa) {
        assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), largura);
        const capturas = process.env.SEUZE_CAPTURAS_CADASTRO;
        if (capturas) await pagina.screenshot({ path: join(capturas, `cadastro-${largura}-${etapa}.png`) });
      }
      if (largura === 375) {
        await digitar(pagina, "Sou eletricista e quero oferecer meus serviços");
        await tocar(pagina, "Abrir Profissional");
      } else {
        await controleDemo(pagina, /^Mariana Alves/);
        await tocar(pagina, "Voltar para as conversas");
        await tocar(pagina, "Seu Zé | Prestadores");
      }
      await verTexto(pagina, /Para receber pedidos, faça seu cadastro/);
      assert.equal(await botao(pagina, "Já tenho conta").isVisible(), true);
      await conferirVisual("entrada");
      await tocar(pagina, "Quero me cadastrar");
      await abrirFlow(pagina, "Fazer cadastro");
      assert.equal(await f.getByLabel("Nome", { exact: true }).inputValue(), "");
      await rodapeFlow(pagina, "Continuar");
      await verTextoEm(f, "Digite seu nome");
      await f.getByLabel("Nome", { exact: true }).fill(nome);
      await preencherAcessoNovo(pagina, "email-invalido");
      await rodapeFlow(pagina, "Continuar");
      await verTextoEm(f, "E-mail inválido");
      if (largura === 1280) {
        const cadastrado = await pagina.evaluate(() => window.SeuZe.app.sessao().contas["conta-0002"].email);
        await preencherAcessoNovo(pagina, cadastrado);
        await rodapeFlow(pagina, "Continuar");
        await verTextoEm(f, "Este e-mail já está em uso");
        assert.equal(await f.getByLabel("Nome", { exact: true }).inputValue(), nome);
      }
      await preencherAcessoNovo(pagina, email);
      await conferirVisual("dados");
      await rodapeFlow(pagina, "Continuar");
      await f.getByLabel("Eletricidade").check();
      await f.getByLabel("tomadas").check();
      await f.getByLabel("Eletricidade").uncheck();
      await f.getByLabel("Eletricidade").check();
      assert.equal(await f.getByLabel("tomadas").isChecked(), false);
      await f.getByLabel("tomadas").check();
      await rodapeFlow(pagina, "Continuar");
      const regiao = f.getByLabel("Região", { exact: true });
      await regiao.selectOption("RS");
      await f.getByLabel("Caxias do Sul", { exact: true }).check();
      await regiao.selectOption("SC");
      await regiao.selectOption("RS");
      assert.equal(await f.getByLabel("Caxias do Sul", { exact: true }).isChecked(), false);
      await f.getByLabel("Caxias do Sul", { exact: true }).check();
      await f.getByLabel("Sexta").check();
      await f.getByLabel("Manhã (8h às 12h)").check();
      await conferirVisual("cidades");
      await tocar(pagina, "Mais opções");
      await f.getByRole("menuitem", { name: "Sair do cadastro" }).click();
      await pagina.locator("#flow-sair").getByRole("button", { name: "Sair", exact: true }).click();
      await abrirFlow(pagina, "Fazer cadastro");
      assert.equal(await f.getByLabel("Nome", { exact: true }).inputValue(), nome);
      assert.equal(await f.getByLabel("Senha", { exact: true }).inputValue(), "");
      await pagina.evaluate(() => window.SeuZe.app.gravado());
      const rascunho = await pagina.evaluate(() => Object.entries(sessionStorage).find(([chave]) => chave.startsWith("seuze.cadastro."))[1]);
      for (const valor of [nome, email, SENHA_TESTE, "confirmacao", "termos"]) assert.ok(!rascunho.includes(valor));
      await pagina.reload();
      await pagina.waitForFunction(() => window.SeuZe?.app);
      await esperarRespostas(pagina);
      await digitar(pagina, "Como funciona para trabalhar pelo Seu Zé?");
      await abrirFlow(pagina, "Fazer cadastro");
      assert.equal(await f.getByLabel("E-mail", { exact: true }).inputValue(), "");
      await f.getByLabel("Nome", { exact: true }).fill(nome);
      await preencherAcessoNovo(pagina, email);
      await rodapeFlow(pagina, "Continuar");
      assert.equal(await f.getByLabel("tomadas").isChecked(), true);
      await rodapeFlow(pagina, "Continuar");
      assert.equal(await f.getByLabel("Caxias do Sul", { exact: true }).isChecked(), true);
      assert.equal(await f.getByLabel("Sexta").isChecked(), true);
      await rodapeFlow(pagina, "Continuar");
      await f.getByLabel("Valor base (R$)").fill("150");
      await f.getByLabel(/Aceito a comissão de 15%/).check();
      await rodapeFlow(pagina, "Enviar cadastro");
      await fecharCodigo(pagina);
      await verTexto(pagina, /Cadastro recebido, Rafael/);
      await conferirVisual("enviado");
      await digitar(pagina, "Como está meu cadastro?");
      await verTexto(pagina, /Seu cadastro está em análise pela equipe/);
      await tocar(pagina, "Minha conta");
      await abrirFlow(pagina, "Abrir minha conta");
      await f.getByRole("button", { name: "Encerrar sessão", exact: true }).click();
      await rodapeFlow(pagina, "Encerrar sessão");
      await digitar(pagina, "Como está meu cadastro?");
      await abrirFlow(pagina, "Entrar");
      await f.getByLabel("Senha", { exact: true }).fill(SENHA_TESTE);
      await rodapeFlow(pagina, "Entrar");
      await verTexto(pagina, "Acesso confirmado");
      await digitar(pagina, "Minha agenda");
      await abrirFlow(pagina, "Abrir agenda");
      await f.getByRole("checkbox", { name: "Sábado", exact: true }).check();
      await rodapeFlow(pagina, "Revisar");
      await verTextoEm(f, /horários vão ficar no seu cadastro/);
      await rodapeFlow(pagina, "Salvar agenda");
      await controleDemo(pagina, "Operação ZeTech");
      const ficha = pagina.locator(".operacao-cartao").filter({ hasText: nome });
      await verTextoEm(ficha, "Disponibilidade: Sexta, Sábado · Manhã");
      await conferirVisual("operacao");
      await ficha.getByRole("button", { name: "Habilitar", exact: true }).click();
      await controleDemo(pagina, "Profissional");
      await esperarRespostas(pagina);
      await verTexto(pagina, /seu cadastro e ele foi aprovado/);
      await pagina.evaluate(() => window.SeuZe.app.gravado());
      await pagina.reload();
      await pagina.waitForFunction(() => window.SeuZe?.app);
      await esperarRespostas(pagina);
      await verTexto(pagina, /Seu cadastro está aprovado/);
      await conferirVisual("aprovado");
      await digitar(pagina, "Quero me cadastrar");
      assert.equal(await botao(pagina, "Fazer cadastro").count(), 0);
      assert.equal(await pagina.evaluate(() => window.SeuZe.app.sessao().contas["conta-0007"].profissional.identidadeVerificada), false);
    }, { busca: QUARTA, largura, altura: 812 });
  });
}

test("aceite do profissional com sessão expirada abre o acesso e aplica ao concluir", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Lia recebe pedido com sessão expirada");
    await tocar(pagina, "Aceitar");
    await verTexto(pagina, "Pra aceitar o pedido, confirme que é você. Leva poucos segundos.");
    assert.equal(await estadoDoPedido(pagina), "pending");
    await restaurarAcesso(pagina);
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
    assert.doesNotMatch(await guardado(pagina), /blob:|\.webp|data:image/, "imagem nunca é guardada");
  }, { busca: QUARTA });
});

// V5: terceira perspectiva, a da Operação ZeTech, com as mesmas regras e registros da conversa.
test("Operação ZeTech: filas visíveis e proposta mediada aguarda as duas partes", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await registrarContestacao(pagina);
    await verTexto(pagina, /protocolo ZT-\d{4}-\d{4}/i);
    await tocar(pagina, "Pedir ajuda");
    await controleDemo(pagina, "Operação ZeTech");
    const tela = pagina.locator("#tela-operacao");
    assert.equal(await tela.isVisible(), true);
    assert.equal(await pagina.locator("#tela-conversa").isVisible(), false);
    await verTextoEm(tela, /Divergência de valor/);
    await verTextoEm(tela, /Indicadores de \d{4}-\d{2}/);
    await verTextoEm(tela, /Em análise/);
    await tela.getByLabel("Justificativa").selectOption("conciliacao");
    await tela.locator("summary", { hasText: "Preparar proposta mediada" }).click();
    await tela.getByRole("button", { name: "Enviar proposta ao prestador" }).click();
    await esperarRespostas(pagina);
    await verTextoEm(tela, /Prestador responde à proposta/);
    await controleDemo(pagina, /^Lia Nunes/);
    await tocar(pagina, "Aceitar proposta da ZeTech");
    await controleDemo(pagina, "Cliente");
    await tocar(pagina, "Continuo sem concordar");
    await controleDemo(pagina, "Operação ZeTech");
    await verTextoEm(tela, /ZeTech acompanha/);
    assert.equal(await pagina.evaluate(() => Object.keys(SeuZe.app.sessao().financeiro.cobrancas).length), 0);
  }, { busca: QUARTA });
});

// V5: modo individual (a outra parte responde sozinha) e exportação de eventos sem dados pessoais.
test("modo individual: o profissional ausente responde sozinho; o CSV sai sem dados pessoais", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Demonstração principal");
    await pagina.locator("#campo").fill("");
    await demo.configuracao(pagina, "modo", "individual");
    await demo.configuracao(pagina, "ambiente", "SC");
    assert.equal(await painel(pagina).locator("#demo-acao-simular, [id^=demo-acao-simular-]").count(), 0, "sem botão redundante no modo individual");
    await fecharPainel(pagina);
    await digitar(pagina, REFERENCIA);
    await tocar(pagina, "Pedir à Lia");
    // A resposta automática sai depois de um instante: avança o relógio até o pedido mudar de estado.
    for (let volta = 0; volta < 20 && (await estadoDoPedido(pagina)) !== "accepted"; volta += 1) await pagina.clock.runFor(500);
    await esperarRespostas(pagina);
    await verTexto(pagina, /Estimativa de mão de obra: R\$ 190,00/);
    assert.equal(await estadoDoPedido(pagina), "accepted", "o cliente ativo ainda confirma");
    const exportar = await botaoNoPainel(pagina, "Exportar eventos (CSV)");
    const download = pagina.waitForEvent("download");
    await exportar.click();
    const arquivo = await download;
    const caminho = await arquivo.path();
    const csv = require("node:fs").readFileSync(caminho, "utf8");
    assert.match(csv, /^﻿build,runId,scenarioId,eventoId,tipo,pedido,papel,persona,participante,origem/);
    assert.match(csv, /,aceite,.*,automacao,/);
    assert.doesNotMatch(csv, /@|Mariana|Lia Nunes|torneira|-29\.|blob:/);
  }, { busca: QUARTA, downloads: true });
});

for (const [largura, altura] of [[360, 640], [375, 812], [412, 915]]) {
  test(`faixa de identificação sem sobreposição em ${largura} x ${altura}`, async () => {
    await abrir(async (pagina) => {
      await digitar(pagina, REFERENCIA);
      await tocar(pagina, "Pedir à Lia");
      const faixa = await pagina.locator("#barra-demo").boundingBox();
      assert.ok(faixa && Math.round(faixa.height) === 32, "faixa de 32 px");
      assert.match(await pagina.locator("#barra-demo").innerText(), /Cliente · Bruno/);
      for (const seletor of ["#barra-demo-abrir", "#barra-demo-alternar"]) {
        const caixa = await pagina.locator(seletor).boundingBox();
        assert.ok(caixa.width >= 32 && caixa.height >= 32, `${seletor} com toque de 32 x 32`);
      }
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
    // v4 (seção 12): 8 cenários principais e 16 em "Mais cenários" (os 15 da v3 que não coincidem e o estado anterior à conclusão).
    assert.equal(titulos.length, 24);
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

test("sem IndexedDB, funciona em memória e avisa uma vez", async () => {
  await abrir(async (pagina) => {
    await pagina.waitForTimeout(50);
    assert.match(await pagina.locator("#aviso").innerText(), /Nesta demonstração, seus dados não serão lembrados neste navegador\./);
    await digitar(pagina, REFERENCIA);
    await verTexto(pagina, "Achei 3 encanadores");
  }, { busca: QUARTA, semArmazenamento: true });
});

// V5: outra aba não sobrescreve em silêncio; a página carrega o que a outra gravou e avisa.
test("outra aba: aviso e a página carrega o que a outra gravou", async () => {
  await abrir(async (pagina, contexto) => {
    await digitar(pagina, "Oi");
    const outra = await contexto.newPage();
    await outra.goto(pagina.url());
    await outra.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    await outra.locator("#campo").fill("Oi");
    await outra.locator("#campo").press("Enter");
    await pagina.waitForTimeout(100);
    assert.match(await pagina.locator("#aviso").innerText(), /Atualizei com o que foi feito em outra aba\./);
    await outra.close();
  }, { http: true });
});

async function abrirSegundaAba(pagina, contexto) {
  await pagina.evaluate(() => window.SeuZe.app.gravado());
  const outra = await contexto.newPage();
  await outra.clock.install({ time: new Date(await pagina.evaluate(() => Date.now())) });
  outra.setDefaultTimeout(5000);
  await outra.goto(pagina.url());
  await outra.waitForFunction(() => window.SeuZe?.app);
  await esperarRespostas(outra);
  return outra;
}

async function acionarControlesConcorrentes(abas, nome) {
  // Fixa os dois alvos antes da primeira gravação. O segundo evento pode chegar
  // depois de o BroadcastChannel redesenhar o botão que a pessoa tinha à frente.
  const controles = await Promise.all(abas.map(async (aba) => {
    const controle = await botao(aba, nome).last().elementHandle();
    assert.ok(controle && await controle.isVisible() && await controle.isEnabled());
    return controle;
  }));
  await Promise.all(controles.map((controle) => controle.dispatchEvent("click")));
}

test("A03: duas abas revisam a mesma proposta e só a primeira confirmação substitui a base", async () => {
  await abrir(async (pagina, contexto) => {
    await cenario(pagina, "Profissional com pedido recebido");
    await controleDemo(pagina, /^Joana Prado/);
    await digitar(pagina, "ofereço 155 na quinta às 16h");
    await tocar(pagina, "Enviar proposta");
    await controleDemo(pagina, "Cliente");
    const outra = await abrirSegundaAba(pagina, contexto);
    await digitar(pagina, "ofereço 160");
    await digitar(outra, "ofereço 165");
    await acionarControlesConcorrentes([pagina, outra], "Enviar proposta");
    await Promise.all([esperarRespostas(pagina), esperarRespostas(outra)]);
    await recarregar(pagina);
    const propostas = await pagina.evaluate(() => Object.values(window.SeuZe.app.sessao().propostas));
    assert.deepEqual(propostas.map((p) => p.estado), ["substituida", "enviada"]);
    assert.equal(propostas[1].parentId, propostas[0].id);
    assert.ok([16000, 16500].includes(propostas[1].maoDeObra));
    await outra.close();
  }, { http: true, busca: QUARTA });
});

test("A03: duas contas escolhem a mesma vaga em abas diferentes e só uma consegue reservar", async () => {
  await abrir(async (pagina, contexto) => {
    await cenario(pagina, "Demonstração principal");
    const outra = await abrirSegundaAba(pagina, contexto);
    await controleDemo(outra, /^Helena Martins/);
    const texto = "Minha torneira da cozinha está pingando, amanhã à tarde, no Centro de Caxias do Sul";
    await digitar(pagina, texto);
    await digitar(outra, texto);
    await acionarControlesConcorrentes([pagina, outra], "Pedir à Lia");
    await Promise.all([esperarRespostas(pagina), esperarRespostas(outra)]);
    await recarregar(pagina);
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.sessao().aparelho.perfilCliente), "mariana");
    assert.equal(await outra.evaluate(() => window.SeuZe.app.sessao().aparelho.perfilCliente), "helena");
    const enviados = await pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.filter((p) => p.estado === "pending" && p.profissionalId === "h4"));
    assert.equal(enviados.length, 1);
    await controleDemo(pagina, /^Lia Nunes/);
    await tocar(pagina, "Aceitar");
    const titular = enviados[0].clienteId === "conta-0002" ? /^Mariana Alves/ : /^Helena Martins/;
    await controleDemo(pagina, titular);
    await tocar(pagina, "Seguir com a reserva");
    await pagarSinal(pagina);
    const reservas = await pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.filter((p) => p.estado === "reserved"));
    assert.deepEqual(reservas.map((p) => p.id), [enviados[0].id]);
    await outra.close();
  }, { http: true, busca: QUARTA });
});

test("A03: a mesma cobrança paga em duas abas gera um pagamento e um repasse", async () => {
  await abrir(async (pagina, contexto) => {
    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await tocar(pagina, "Está certo");
    await pagina.evaluate(() => window.SeuZe.app.gravado());
    const outra = await contexto.newPage();
    await outra.clock.install({ time: new Date(await pagina.evaluate(() => Date.now())) });
    outra.setDefaultTimeout(5000);
    await outra.goto(pagina.url());
    await outra.waitForFunction(() => window.SeuZe?.app);
    await Promise.all([tocar(pagina, "Ver pagamento"), tocar(outra, "Ver pagamento")]);
    await Promise.all([pagina, outra].map((aba) => aba.locator("#folha").getByRole("button", { name: "Pagar com Pix" }).click()));
    await Promise.all([pagina.clock.runFor(6500), outra.clock.runFor(6500)]);
    // Os eventos do provedor só são agendados após o commit da etapa anterior.
    for (let etapa = 0; etapa < 8; etapa += 1) {
      await Promise.all([pagina, outra].map((aba) => aba.evaluate(() => window.SeuZe.app.gravado())));
      if (await pagina.evaluate(() => Object.values(window.SeuZe.app.sessao().financeiro.repasses).some((r) => r.estado === "confirmado"))) break;
      await Promise.all([pagina.clock.runFor(1500), outra.clock.runFor(1500)]);
    }
    await Promise.all([esperarRespostas(pagina), esperarRespostas(outra)]);
    await recarregar(pagina);
    const financeiro = await pagina.evaluate(() => window.SeuZe.app.sessao().financeiro);
    assert.equal(Object.keys(financeiro.cobrancas).length, 1);
    for (const tipo of ["pagamento_recebido", "comissao_recebida", "repasse"]) {
      assert.equal(financeiro.lancamentos.filter((item) => item.tipo === tipo).length, 1, tipo);
    }
    assert.equal(Object.values(financeiro.repasses)[0].estado, "confirmado");
    await outra.close();
  }, { http: true, busca: QUARTA });
});

test("V6-09: Pix e cartão concorrentes em duas abas confirmam um único sinal", async () => {
  await abrir(async (pagina, contexto) => {
    await cenario(pagina, "Demonstração principal");
    await enviarCampo(pagina);
    await tocar(pagina, "Pedir à Lia");
    const pedidoId = await pagina.evaluate(() => SeuZe.app.sessao().atualId);
    await controleDemo(pagina, /^Lia Nunes/);
    await tocar(pagina, "Aceitar");
    await controleDemo(pagina, /^Mariana Alves/);
    await tocar(pagina, "Seguir com a reserva");
    await pagina.evaluate(() => SeuZe.app.gravado());
    const outra = await abrirSegundaAba(pagina, contexto);
    await esperarRespostas(outra);
    await Promise.all([tocar(pagina, "Ver pagamento"), tocar(outra, "Ver pagamento")]);
    await Promise.all([tocar(pagina, "Pagar com Pix"), tocar(outra, "Pagar com cartão à vista")]);
    for (let etapa = 0; etapa < 8; etapa += 1) {
      await Promise.all([pagina, outra].map((aba) => aba.evaluate(() => SeuZe.app.gravado())));
      if (await estadoDoPedido(pagina) === "reserved") break;
      await Promise.all([pagina.clock.runFor(1500), outra.clock.runFor(1500)]);
    }
    await recarregar(pagina);
    const dados = await pagina.evaluate((id) => {
      const s = SeuZe.app.sessao();
      const f = s.financeiro;
      return { pedido: s.pedidos.find((p) => p.id === id), cobrancas: Object.values(f.cobrancas).filter((c) => c.objetoId === id),
        lancamentos: f.lancamentos.filter((l) => l.pedidoId === id), repasses: Object.values(f.repasses).filter((r) => r.pedidoId === id) };
    }, pedidoId);
    assert.equal(dados.pedido.estado, "reserved");
    assert.equal(dados.pedido.eventos.filter((e) => e.tipo === "reserved").length, 1);
    assert.equal(dados.cobrancas.length, 1);
    assert.ok(dados.cobrancas[0].transacaoId);
    assert.deepEqual(dados.lancamentos.map((l) => [l.tipo, l.valor]), [["sinal_recebido", 3800]]);
    assert.deepEqual(dados.repasses, []);
    await outra.close();
  }, { http: true, busca: QUARTA });
});

test("V6-08: duas abas disputam aceite e mediação da mesma revisão após recarga", async () => {
  await abrir(async (pagina, contexto) => {
    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await registrarContestacao(pagina);
    await justificarComposicao(pagina);
    await pagina.evaluate(() => SeuZe.app.gravado());
    const outra = await abrirSegundaAba(pagina, contexto);
    await esperarRespostas(outra);
    const aprovar = await botao(pagina, "Aprovar valor revisado").last().elementHandle();
    const discordar = await botao(outra, "Continuo sem concordar").last().elementHandle();
    assert.ok(await aprovar.isEnabled() && await discordar.isEnabled());
    await Promise.all([aprovar.dispatchEvent("click"), discordar.dispatchEvent("click")]);
    await Promise.all([pagina, outra].map((aba) => aba.evaluate(() => SeuZe.app.gravado())));
    await recarregar(pagina);
    const { casos, tipos, total } = await pagina.evaluate(() => {
      const s = SeuZe.app.sessao();
      return { casos: Object.values(s.ocorrencias), tipos: s.eventos.map(e => e.tipo), total: Object.values(s.financeiro.cobrancas).length };
    });
    assert.equal(casos.length, 1);
    assert.equal(tipos.filter((tipo) => tipo === "conclusao_fisica").length, 1);
    assert.equal(tipos.filter((tipo) => ["valor_aprovado", "divergencia_persistente"].includes(tipo)).length, 1);
    assert.equal(total, casos[0].status === "resolvida" ? 1 : 0);
    await outra.close();
  }, { http: true, busca: QUARTA });
});

test("V6-08: sessão vencida retoma revisão na conta do prestador e recusa controle histórico", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await registrarContestacao(pagina);
    await controleDemo(pagina, /^Lia Nunes/);
    await controleDemo(pagina, "Expirar sessão agora");
    await tocar(pagina, "Corrigir valor");
    await restaurarAcesso(pagina);
    await tocar(pagina, "Abrir revisão");
    const flow = pagina.locator("#flow");
    assert.equal(await flow.getByLabel("Mão de obra (R$)").inputValue(), "190");
    await flow.getByLabel("Mão de obra (R$)").fill("182,50");
    await flow.getByLabel("Justificativa").selectOption("erro");
    await tocar(pagina, "Conferir revisão");
    await verTextoEm(flow, /Total revisado: R\$ 182,50/);
    await tocar(pagina, "Enviar revisão");
    await esperarRespostas(pagina);
    await controleDemo(pagina, "Cliente");
    assert.equal(await botao(pagina, "Está certo").last().isEnabled(), false);
    await controleDemo(pagina, /^Helena Martins/);
    assert.equal(await botao(pagina, "Aprovar valor revisado").count(), 0);
    await controleDemo(pagina, /^Mariana Alves/);
    await tocar(pagina, "Aprovar valor revisado");
    assert.equal(await pagina.evaluate(() => Object.values(SeuZe.app.sessao().financeiro.cobrancas)[0].valor), 18250);
  }, { http: true, busca: QUARTA });
});

/*
 * V6-12, corretiva da revisão do valor final. Ponto de partida: cenário
 * "Serviço passou, falta concluir" (Mariana e Lia, R$ 190 combinados, pedido
 * anterior ao sinal). A Lia informa R$ 300 de mão de obra e R$ 150 de
 * materiais; o restante usa os botões e o formulário visíveis. O caso com
 * sinal (R$ 150, R$ 30 e saldo de R$ 420) está em tests/dialog.test.js.
 */
// Fechamento V6-12: os três motores do projeto, em desktop claro e em 360 × 640 escuro.
for (const navegador of ["chromium", "firefox", "webkit"]) for (const [nome, viewport] of [["desktop claro", { largura: 1280, altura: 860 }], ["360 × 640 escuro", { largura: 360, altura: 640, esquema: "dark" }]]) {
  test(`V6-12 revisão (${navegador}, ${nome}): Solicitar revisão abre o formulário, fecha sem enviar e envia pelo teclado`, async (contexto) => {
    if (!navegadores[navegador]) return contexto.skip(falhasDeMotor[navegador]);
    await abrir(async (pagina) => {
      const sessao = () => pagina.evaluate(() => window.SeuZe.app.sessao());
      await cenario(pagina, "Serviço passou, falta concluir");
      await controleDemo(pagina, /^Lia Nunes/);
      await tocar(pagina, "Concluí");
      await tocar(pagina, "Outro valor");
      await digitar(pagina, "300");
      await tocar(pagina, "Teve material");
      await digitar(pagina, "150");
      await controleDemo(pagina, "Cliente");
      await verTexto(pagina, "Confirmar a realização registra que o serviço foi feito. O aceite dos novos valores acontece depois da revisão.");
      assert.equal(await botao(pagina, "Está certo").count(), 0, "o aceite genérico não aparece fora do acordo");
      await tocar(pagina, "Confirmar realização");
      await verTexto(pagina, /Realização confirmada ✅/);
      assert.equal(await botao(pagina, "Contestar valor").count(), 0, "sem cartão intermediário");

      // Um toque abre a tela de revisão, com foco no título e sem tela anterior.
      await abrirFlow(pagina, "Solicitar revisão");
      const f = flow(pagina);
      assert.equal(await f.locator(".flow-titulo").innerText(), "Solicitar revisão do valor");
      assert.equal(await pagina.evaluate(() => document.activeElement.id), "flow-titulo", "foco inicial no título");
      assert.equal(await f.getByRole("button", { name: "Voltar" }).count(), 0);
      await verTextoEm(f, /A Lia vai receber esta solicitação para corrigir ou justificar os valores/);
      await verTextoEm(f, "Nada é enviado antes de Enviar solicitação.");
      const enviar = f.getByRole("button", { name: "Enviar solicitação", exact: true });
      await enviar.scrollIntoViewIfNeeded();
      const caixa = await enviar.boundingBox();
      assert.ok(caixa && caixa.y >= 0 && caixa.y + caixa.height <= viewport.altura, "botão final alcançável na tela");

      // Fechar sem enviar: o foco volta ao cartão, nada é registrado e o cartão continua ativo.
      await f.getByRole("button", { name: "Fechar", exact: true }).click();
      if (await pagina.locator("#flow-sair").isVisible()) await pagina.locator("#flow-sair").getByRole("button", { name: "Sair" }).click();
      await pagina.waitForFunction(() => !document.querySelector("#flow").open);
      await pagina.waitForTimeout(30);
      await esperarRespostas(pagina);
      assert.match(await pagina.evaluate(() => document.activeElement.textContent), /Solicitar revisão/, "foco devolvido ao cartão");
      await verTexto(pagina, "A solicitação não foi enviada e a Lia não foi avisada. Quando quiser, toque em Solicitar revisão.");
      assert.deepEqual(Object.values((await sessao()).ocorrencias || {}), []);
      assert.equal(await botao(pagina, "Solicitar revisão").last().isEnabled(), true);

      // Teclado: reabre, tenta enviar sem motivo, vê o erro no campo, corrige e envia uma vez.
      await botao(pagina, "Solicitar revisão").last().focus();
      await pagina.keyboard.press("Enter");
      await f.locator(".flow-titulo").waitFor();
      await enviar.focus();
      await pagina.keyboard.press("Enter");
      const motivo = f.getByLabel("Motivo da revisão", { exact: true });
      assert.equal(await motivo.getAttribute("aria-invalid"), "true");
      assert.equal(await pagina.evaluate(() => document.activeElement.tagName), "SELECT", "foco no campo com erro");
      const erroId = (await motivo.getAttribute("aria-describedby")).split(" ").find((id) => id.includes("erro"));
      assert.match(await pagina.locator(`[id="${erroId}"]`).innerText(), /Campo obrigatório/);
      assert.deepEqual(Object.values((await sessao()).ocorrencias || {}), [], "formulário inválido não avança");
      await motivo.focus();
      await motivo.selectOption("diferente");
      await pagina.keyboard.press("Tab");
      await pagina.keyboard.type("Conferir materiais");
      await enviar.focus();
      await pagina.keyboard.press("Enter");
      await pagina.waitForFunction(() => !document.querySelector("#flow").open);
      await pagina.waitForTimeout(30);
      await esperarRespostas(pagina);
      await verTexto(pagina, "Solicitação de revisão enviada ✓");
      await verTexto(pagina, /Solicitação de revisão enviada à Lia ✅\nAgora a Lia precisa corrigir ou justificar os valores\./);
      const casos = Object.values((await sessao()).ocorrencias);
      assert.equal(casos.length, 1);
      assert.equal(await botao(pagina, "Solicitar revisão").last().isDisabled(), true, "o cartão enviado fica marcado como usado");

      // Recarga e troca de perfil: a profissional recebe as ações; o cliente vê quem precisa agir.
      await recarregar(pagina);
      await esperarRespostas(pagina);
      await verTexto(pagina, /Solicitação de revisão enviada à Lia/);
      await controleDemo(pagina, /^Lia Nunes/);
      await verTexto(pagina, /Mariana confirmou a realização e solicitou a revisão do valor\./);
      for (const rotulo of ["Corrigir valor", "Justificar valor", "Pedir ajuda à ZeTech"]) assert.equal(await botao(pagina, rotulo).last().isEnabled(), true, rotulo);
      await tocar(pagina, "Justificar valor");
      await verTexto(pagina, /Você mantém R\$ 450 e escolhe a justificativa\. Mariana só recebe a revisão depois de Enviar revisão\./);
      await abrirFlow(pagina, "Abrir revisão");
      await verTextoEm(f, "Os valores apresentados serão mantidos.");
      await f.getByLabel("Justificativa").selectOption("escopo");
      await rodapeFlow(pagina, "Conferir revisão");
      assert.equal((await sessao()).ocorrencias[casos[0].id].proximoPasso, "prestador", "conferir não envia");
      await rodapeFlow(pagina, "Enviar revisão");
      await verTexto(pagina, /Revisão enviada para Mariana ✅/);
      await controleDemo(pagina, "Cliente");
      await verTexto(pagina, /A Lia respondeu à sua solicitação de revisão\nCombinado original: R\$ 190/);
      await verTexto(pagina, /Saldo a pagar após o aceite: R\$ 450\./);
      await tocar(pagina, "Aceitar condições");
      await verTexto(pagina, /Condições da revisão aceitas ✅/);
      const fin = (await sessao()).financeiro;
      assert.deepEqual(Object.values(fin.cobrancas).map((c) => [c.finalidade, c.valor]), [["servico", 45000]]);
      await tocar(pagina, "Ver pagamento");
      await verTextoEm(pagina.locator("#folha"), "R$ 450");
    }, { http: true, busca: QUARTA, navegador, ...viewport });
  });
}

test("localização concedida: só a precisão aparece e nada de coordenadas", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "minha torneira está pingando");
    assert.deepEqual(await pagina.evaluate(() => window.__permissoes), [], "nenhum pedido antes do toque");
    await botao(pagina, "Enviar localização").last().click();
    await pagina.locator("#folha").getByRole("button", { name: /Usar a localização do aparelho/ }).click();
    await pagina.waitForFunction(() => document.querySelectorAll(".balao-localizacao").length > 0);
    await esperarRespostas(pagina);
    await verTexto(pagina, /Precisão de cerca de 25 m/);
    const html = await pagina.content();
    assert.doesNotMatch(html, /-23[.,]5|-46[.,]6/, "coordenadas não aparecem no DOM");
    assert.doesNotMatch(await guardado(pagina), /-23[.,]5|-46[.,]6|latitude|longitude/);
    assert.deepEqual(await pagina.evaluate(() => window.__permissoes), ["geolocalizacao"]);
    // V5 (D6): a posição de teste fica fora dos recortes; o Seu Zé oferece escolher a cidade.
    await verTexto(pagina, /fora das cidades que atendo por enquanto/);
    await tocar(pagina, "Serra Gaúcha (RS)");
    await escolherNaLista(pagina, "Ver cidades", /Caxias do Sul/);
    await controleDemo(pagina, "Reiniciar interface");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.temPosicao()), false, "coordenadas apagadas");
  }, { http: true, permissoes: ["geolocation"], geolocalizacao: { latitude: -23.55, longitude: -46.63, accuracy: 25 } });
});

test("perfil comercial e lista de conversas com a prévia do pedido", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Retomada depois de recarregar");
    await botao(pagina, "Dados de Seu Zé").click();
    const perfil = pagina.locator("#perfil");
    await perfil.locator(".perfil-privacidade summary").click();
    await verTextoEm(perfil, "O cadastro e os registros dos pedidos ficam neste navegador.");
    await verTextoEm(perfil, "As mensagens, fotos, áudios e pontos de referência ficam na aba até a recarga.");
    assert.match(await perfil.locator(".perfil-privacidade").innerText(), /Não há contratações nem cobranças reais/);
    const avatar = perfil.locator(".avatar-perfil");
    assert.match(await avatar.getAttribute("src"), /seu-ze-512\.webp$/);
    assert.doesNotMatch(await perfil.innerText(), /@|https?:/);
    await perfil.getByRole("button", { name: "Voltar à conversa" }).click();
    await recarregar(pagina);
    await esperarRespostas(pagina);
    await pagina.evaluate(() => window.SeuZe.app.sessao());
    await controleDemo(pagina, "Reiniciar interface");
    await botao(pagina, "Voltar para as conversas").click();
    assert.match(await pagina.getByRole("button", { name: /^Seu Zé\./ }).innerText(), /Pedido aguardando a Lia/);
  }, { busca: QUARTA });
});

test("remove avisos acadêmicos e mantém informação essencial de privacidade", async () => {
  await abrir(async (pagina) => {
    assert.equal(await pagina.locator(".aviso-demo, .linha-aviso-demo").count(), 0);
    assert.doesNotMatch(await pagina.title(), /acad[eê]mic|prot[oó]tipo/i);
    const descricao = await pagina.locator('meta[name="description"]').getAttribute("content");
    assert.doesNotMatch(descricao, /acad[eê]mic|prot[oó]tipo|dados fict[ií]cios/i);
    assert.match(await pagina.locator(".inicio-conversa").innerText(), /Sem contratações ou cobranças reais/);
    assert.doesNotMatch((await pagina.locator("body").innerText()).replace(await pagina.locator(".inicio-conversa").innerText(), ""), /acad[eê]mic|prot[oó]tipo|dados fict[ií]cios|ambiente de avaliação/i);
    await pagina.locator(".inicio-conversa").click();
    assert.match(await pagina.locator("#perfil .perfil-privacidade").innerText(), /registros dos pedidos ficam neste navegador/);
    await pagina.locator("#perfil").getByRole("button", { name: "Voltar à conversa" }).click();
    await digitar(pagina, REFERENCIA);
    assert.equal(await pagina.locator("#mensagens .nota-simulado").count(), 0);
    assert.equal(await pagina.locator("#mensagens .template-rodape").filter({ hasText: "simulados" }).count(), 0);
  });
});

test("Helena de fábrica volta com nome atualizado no seletor após ler a rodada antiga do IndexedDB", async () => {
  await abrir(async (pagina) => {
    await controleDemo(pagina, /^Helena Martins/);
    const [legado] = JSON.parse(await guardado(pagina));
    const id = "conta-0005";
    assert.equal(legado.contas[id].nome, "Helena Krause");
    await recarregar(pagina);
    await abrirPainel(pagina);
    await pagina.locator("#demo-contas > summary").click();
    assert.equal(await pagina.locator("#demo-perfil-select option:checked").innerText(), "Helena Martins");
    const [atual] = JSON.parse(await guardado(pagina));
    assert.deepEqual(atual.contas[id], { ...legado.contas[id], nome: "Helena Martins" });
    assert.deepEqual(atual.pedidos, legado.pedidos);
    assert.equal(atual.rodada.runId, legado.rodada.runId);
  }, { http: true, preparar: () => {
    // Monta a rodada anterior apenas no contexto descartável desta primeira visita.
    if (sessionStorage.getItem("ensaio-nome-antigo")) return;
    sessionStorage.setItem("ensaio-nome-antigo", "1");
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (valor, chave) {
      const conta = valor?.contas?.["conta-0005"];
      if (this.name === "rodadas" && conta?.fabrica) conta.nome = "Helena Krause";
      return put.call(this, valor, chave);
    };
  } });
});

test("menu essencial e lista de contas recolhida em celular e desktop", async () => {
  for (const largura of [375, 1280]) {
    await abrir(async (pagina) => {
      await abrirPainel(pagina);
      const menu = painel(pagina);
      const contas = menu.locator("#demo-contas");
      const avancado = menu.locator("#demo-avancado");
      assert.equal(await contas.evaluate((el) => el.open), false);
      assert.equal(await avancado.evaluate((el) => el.open), false);
      assert.equal(await menu.locator("#demo-perfil-select").isVisible(), false);
      assert.equal(await menu.locator(".demo-filtros, .lista-perfis").count(), 0);
      for (const nome of ["Cliente", "Profissional"]) assert.ok(await menu.getByRole("button", { name: nome, exact: true }).isVisible());
      for (const nome of ["Operação ZeTech", "Claro", "Exportar eventos (CSV)", "Restaurar demonstração"]) {
        assert.equal(await menu.getByRole("button", { name: nome, exact: true }).isVisible(), false);
      }

      await contas.locator("summary").click();
      const seletor = menu.locator("#demo-perfil-select");
      assert.deepEqual(await seletor.locator("option").evaluateAll(itens => itens.map(i => i.value)), ["bruno", "mariana", "helena", "otavio"]);
      await menu.getByRole("button", { name: "Profissional", exact: true }).click();
      assert.equal(await menu.isVisible(), largura >= 720);
      await abrirPainel(pagina);
      assert.equal(await contas.evaluate(el => el.open), false);
      await contas.locator("summary").click();
      assert.equal(await seletor.locator('option[value="bruno"]').count(), 0);
      await seletor.selectOption("carlos");
      await esperarRespostas(pagina);
      assert.equal(await pagina.evaluate(() => window.SeuZe.app.sessao().aparelho.perfilProfissional), "carlos");
      await abrirPainel(pagina);
      await avancado.locator(":scope > summary").click();
      assert.ok(await menu.getByRole("button", { name: "Operação ZeTech", exact: true }).isVisible());
      assert.equal(await menu.getByRole("button", { name: "Exportar eventos (CSV)" }).isVisible(), false);
      await menu.locator("#demo-evidencias > summary").click();
      assert.ok(await menu.getByRole("button", { name: "Exportar eventos (CSV)" }).isVisible());
      await menu.locator("#demo-cenarios > summary").click();
      assert.equal(await menu.locator("#demo-evidencias").evaluate(e => e.open), false);
      assert.ok(await menu.getByLabel("Cenário", { exact: true }).isVisible());
      const medidas = await pagina.evaluate(() => ({ largura: document.documentElement.clientWidth, conteudo: document.documentElement.scrollWidth }));
      assert.ok(medidas.conteudo <= medidas.largura, "o menu não cria rolagem horizontal");
    }, { busca: QUARTA, largura, altura: 860 });
  }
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
    await botaoNoPainel(pagina, "Avançar 24 h");
    assert.match(await painel(pagina).locator(".demo-info").innerText(), /Relógio simulado: qua 02\/12 10:0\d/);
  }, { busca: QUARTA });
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    assert.equal(await pagina.locator("#mensagens time").first().innerText(), "15:00");
    await botaoNoPainel(pagina, "Avançar 24 h");
    assert.doesNotMatch(await painel(pagina).locator(".demo-info").innerText(), /Relógio simulado/);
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
    await folha.waitFor({ state: "hidden" });
    assert.equal(await folha.isVisible(), false);
    assert.equal(await pagina.evaluate(() => document.activeElement.getAttribute("aria-label")), "Emojis", "foco devolvido ao controle de origem");
    await botao(pagina, "Mais opções").focus();
    await pagina.keyboard.press("Enter");
    await pagina.getByRole("menu").waitFor();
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
      // v4: no desktop a moldura ocupa a altura toda e até 600 px de largura.
      if (largura >= 720) assert.ok(moldura.width <= 600 && moldura.width >= 560 && moldura.x > 0 && moldura.height >= altura - 80, "moldura centralizada até 600 px, altura quase toda");
      else assert.equal(Math.round(moldura.width), largura);
      const pequenos = await pagina.evaluate(() => [...document.querySelectorAll("button")].filter((item) => {
        const caixa = item.getBoundingClientRect();
        // Faixa de identificação: 32 x 32 (6.2); demais botões respeitam o alvo mínimo AA.
        const minimo = item.classList.contains("barra-demo-botao") ? 31.5 : 43.5;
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

test("identifica corretamente os canais, as imagens e o perfil no celular e no desktop", async () => {
  for (const largura of [375, 1280]) {
    await abrir(async (pagina) => {
      const cabecalho = pagina.locator(".contato-nome");
      const avatar = pagina.locator(".avatar-cabecalho");
      await avatar.evaluate((imagem) => imagem.decode());
      assert.equal(await cabecalho.innerText(), "Seu Zé");
      assert.match(await avatar.getAttribute("src"), /seu-ze-192\.webp$/);

      await controleDemo(pagina, "Profissional");
      await avatar.evaluate((imagem) => imagem.decode());
      assert.equal(await cabecalho.innerText(), "Seu Zé | Prestadores");
      assert.match(await avatar.getAttribute("src"), /seu-ze-profissional-192\.jpg$/);
      assert.ok(await cabecalho.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight));

      await pagina.locator('[data-acao="perfil"]').click();
      const perfil = pagina.locator("#perfil");
      await perfil.getByRole("heading", { name: "Seu Zé | Prestadores" }).waitFor();
      const avatarPerfil = perfil.locator(".avatar-perfil");
      await avatarPerfil.evaluate((imagem) => imagem.decode());
      assert.match(await avatarPerfil.getAttribute("src"), /seu-ze-profissional-512\.jpg$/);
      assert.equal(await perfil.locator(".perfil-tipo").innerText(), "Atendimento ao profissional");
      await perfil.getByRole("button", { name: "Voltar à conversa" }).click();

      await controleDemo(pagina, "Cliente");
      await avatar.evaluate((imagem) => imagem.decode());
      assert.equal(await cabecalho.innerText(), "Seu Zé");
      assert.match(await avatar.getAttribute("src"), /seu-ze-192\.webp$/);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), largura, "sem rolagem horizontal");
    }, { largura, altura: 812 });
  }
});

test("atalhos entre canais preservam perfis, pedido e conversa até o retorno", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Profissional com pedido recebido");
    const estadoDosCanais = () => pagina.evaluate(() => {
      const s = window.SeuZe.app.sessao();
      return { cliente: s.aparelho.perfilCliente, profissional: s.aparelho.perfilProfissional,
        sessoes: Object.values(s.contas).map(c => [c.id, c.sessao]), pedidos: s.pedidos.map(p => [p.id, p.estado, p.versao]) };
    });
    const antes = await estadoDosCanais();
    await digitar(pagina, "Sou eletricista e quero oferecer meus serviços");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.perspectiva()), "cliente");
    await tocar(pagina, "Abrir Profissional");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.perspectiva()), "profissional");
    await digitar(pagina, "Preciso contratar alguém para consertar uma torneira");
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.perspectiva()), "profissional");
    await tocar(pagina, "Abrir Cliente");
    await tocar(pagina, "Voltar para as conversas");
    await tocar(pagina, "Seu Zé | Prestadores");
    await verTexto(pagina, "Preciso contratar alguém para consertar uma torneira");
    await tocar(pagina, "Voltar para as conversas");
    await tocar(pagina, "Seu Zé");
    assert.deepEqual(await estadoDosCanais(), antes);
    await verTexto(pagina, "Sou eletricista e quero oferecer meus serviços");
  });
});

test("abre por subdiretório HTTP com caminhos relativos e mostra a versão local", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, "Oi");
    await verTexto(pagina, "contratar um serviço para sua casa");
    const avatar = await pagina.locator(".avatar-cabecalho").evaluate((imagem) => ({ largura: imagem.naturalWidth, src: imagem.getAttribute("src") }));
    assert.ok(avatar.largura > 0, "avatar carregado");
    assert.match(avatar.src, /seu-ze-192\.webp$/, "avatar do personagem, não o monograma");
    await botaoNoPainel(pagina, "Avançar 24 h");
    assert.match(await painel(pagina).locator(".demo-info").innerText(), /Versão local/);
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
      const alvos = document.querySelectorAll(".texto, .meta time, .contato-status, .contato-nome, .botao-resposta:not(:disabled), .separador span, #campo, .aviso-sistema, .template-rodape, .barra-demo-quem");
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

for (const navegador of ["chromium", "firefox", "webkit"]) {
  test(`Compatibilidade em ${navegador}: cadastro, escolha e recuperação de acesso`, async (contexto) => {
    if (!navegadores[navegador]) return contexto.skip(falhasDeMotor[navegador]);
    await abrir(async (pagina) => {
      await digitar(pagina, REFERENCIA);
      await verTexto(pagina, "Achei 3 encanadores");
      await tocar(pagina, "Pedir à Lia");
      const codigo = await cadastrarCliente(pagina);
      await verTexto(pagina, "Cadastro enviado ✓");
      await controleDemo(pagina, "Expirar sessão agora");
      await digitar(pagina, "minha conta");
      await abrirFlow(pagina, "Entrar");
      await flow(pagina).getByText("Esqueci a senha", { exact: true }).click();
      await flow(pagina).getByLabel("Código", { exact: true }).fill(codigo);
      await flow(pagina).getByLabel("Nova senha", { exact: true }).fill(SENHA_RECUPERADA);
      await flow(pagina).getByLabel("Confirme a senha", { exact: true }).fill(SENHA_RECUPERADA);
      await rodapeFlow(pagina, "Trocar senha e entrar");
      assert.notEqual(await fecharCodigo(pagina), codigo);
      await verTexto(pagina, "Senha trocada ✓");
      assert.ok(!(await guardado(pagina)).includes(codigo));
    }, { navegador, http: true, busca: QUARTA });
  });
}

// ---------- v4 (seção 14.4) ----------

// Fluxo da seção 5.3 com o atalho ⇄: devolve o número de toques (sem contar digitar a mensagem inicial).
async function jornadaCompleta(pagina, { texto, entrada, estimativa }) {
  let toques = 0;
  const toque = async (nome, local = pagina) => {
    await local.getByRole("button", typeof nome === "string" ? { name: nome, exact: true } : { name: nome }).last().click();
    toques += 1;
    await esperarRespostas(pagina);
  };
  // V5 (D7): a sessão segue o relógio real; avançar o atendimento não pede login de novo.
  let pedidosDeAcesso = 0;
  const semPedidoDeAcesso = async () => {
    // Só conta pedidos de acesso novos (o de antes de restaurar o acesso continua na conversa).
    assert.ok((await botao(pagina, "Entrar").count()) <= pedidosDeAcesso, "avançar o relógio do atendimento não pede login");
  };
  await digitar(pagina, texto);
  const pedir = pagina.getByRole("button", { name: /^Pedir (à|ao) / }).last();
  const profissional = (await pedir.innerText()).replace(/^Pedir (à|ao) /, "").trim();
  await pedir.click();
  toques += 1;
  await esperarRespostas(pagina);
  if (entrada === "cadastro") {
    await abrirFlow(pagina, "Fazer cadastro");
    toques += 1;
    // V5: e-mail, senha e confirmação (3 ações digitadas), aceite e envio; depois fecha o código de recuperação.
    await preencherAcessoNovo(pagina);
    toques += 3;
    await flow(pagina).getByLabel("Li e aceito os termos e a privacidade").check();
    toques += 1;
    await rodapeFlow(pagina, "Criar conta e enviar pedido");
    toques += 1;
    await fecharCodigo(pagina);
    toques += 1;
  } else if (entrada === "restaurar") {
    // Conta de fábrica com sessão encerrada: o coordenador restaura o acesso (D5).
    await restaurarAcesso(pagina);
    toques += 3;
    pedidosDeAcesso = await botao(pagina, "Entrar").count();
  }
  assert.equal(await pagina.evaluate(() => window.SeuZe.app.estadoDemo().atendimento.estado), "pending", "pedido enviado");
  const pedidoId = await pagina.evaluate(() => window.SeuZe.app.sessao().atualId);
  await toque(new RegExp(`^Abrir conversa d[ao] ${profissional}`), pagina.locator("#barra-demo"));
  assert.equal(await pagina.evaluate(() => window.SeuZe.app.perspectiva()), "profissional");
  await verTexto(pagina, /Novo pedido de /);
  await toque("Aceitar");
  await toque(/^Voltar para/, pagina.locator("#barra-demo"));
  await verTexto(pagina, `Estimativa de mão de obra: R$ ${estimativa},00.`);
  await verTexto(pagina, `o sinal é de R$ ${estimativa * 0.2},00,`);
  await toque("Seguir com a reserva");
  await pagarSinal(pagina, "Pagar com Pix", pedidoId);
  toques += 2;
  await verTexto(pagina, /✅/);
  await pagina.locator("#barra-demo-abrir").click();
  toques += 1;
  await (await demo.botao(pagina, "Avançar para depois do serviço")).click();
  toques += 1;
  await esperarRespostas(pagina);
  await fecharPainel(pagina);
  await toque(new RegExp(`^Abrir conversa d[ao] ${profissional}`), pagina.locator("#barra-demo"));
  await toque("Concluí");
  await semPedidoDeAcesso();
  await toque(/^Manter R\$/);
  // V5 (D1 e D2): materiais discriminados, aprovação do cliente e pagamento de teste pela folha.
  await toque("Só mão de obra");
  await verTexto(pagina, /Enviei para .* conferir/);
  await toque(/^Voltar para/, pagina.locator("#barra-demo"));
  await toque("Está certo");
  await toque("Ver pagamento");
  const folha = pagina.locator("#folha");
  await verTextoEm(folha, "Pagamento de teste. Nenhum dinheiro será movimentado.");
  assert.match(await folha.locator(".pagamento-codigo").innerText(), /^DEMO SEM VALOR /);
  await folha.getByRole("button", { name: "Pagar com Pix" }).click();
  toques += 1;
  await pagina.clock.runFor(1500);
  await esperarRespostas(pagina);
  await verTexto(pagina, /Pagamento confirmado ✅/);
  await escolherNaLista(pagina, "Avaliar", /^5 /);
  toques += 3;
  await semPedidoDeAcesso();
  await pagina.waitForFunction(id => window.SeuZe.app.sessao().pedidos.find(p => p.id === id)?.avaliacao === 5, pedidoId);
  await pagina.evaluate(() => window.SeuZe.app.gravado());
  await pagina.reload();
  await pagina.waitForFunction(() => window.SeuZe?.app);
  const final = await pagina.evaluate(id => window.SeuZe.app.sessao().pedidos.find(p => p.id === id), pedidoId);
  assert.equal(final.estado, "completed");
  assert.equal(final.avaliacao, 5, "avaliação registrada");
  await digitar(pagina, "Qual foi o último serviço que pedi?");
  await verTexto(pagina, /avaliado com 5/);
  return { toques, area: final.categoria };
}

const JORNADAS = [
  { nome: "Bruno novo com encanador", cenario: null, texto: REFERENCIA, entrada: "cadastro", area: "hidraulica", estimativa: 190 },
  { nome: "Mariana com sessão e eletricista", cenario: "Demonstração principal", texto: "A tomada da sala parou de funcionar, só nesse ponto, amanhã à tarde, no Centro", entrada: null, area: "eletricidade", estimativa: 170 },
  { nome: "Mariana com sessão encerrada e pequenos reparos", cenario: "Sessão encerrada e volta ao ponto", texto: "Quero instalar uma prateleira na sala, sexta à tarde, no Centro de Caxias do Sul", entrada: "restaurar", area: "reparos", estimativa: 190 },
];

for (const jornada of JORNADAS) {
  test(`5.3 com o atalho ⇄: ${jornada.nome}, até a avaliação`, async () => {
    await abrir(async (pagina) => {
      if (jornada.cenario) {
        await cenario(pagina, jornada.cenario);
        await pagina.locator("#campo").fill("");
      }
      const { toques, area } = await jornadaCompleta(pagina, jornada);
      assert.equal(area, jornada.area);
      assert.ok(toques <= 32, `${toques} toques, incluindo dois do sinal`);
    }, { busca: QUARTA });
  });
}

test("trocar de perspectiva pelo atalho não muda sessão, pedido nem o perfil do outro lado", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Profissional com pedido recebido");
    const foto = () => pagina.evaluate(() => {
      const s = window.SeuZe.app.sessao();
      return {
        contas: JSON.stringify(Object.values(s.contas).filter((conta) => conta.perfilDemo !== "joana").map((conta) => [conta.id, conta.sessao])),
        pedidos: JSON.stringify(s.pedidos.map((p) => [p.id, p.estado, p.versao])),
        cliente: s.aparelho.perfilCliente,
      };
    });
    const antes = await foto();
    await pagina.locator("#barra-demo-alternar").click();
    await esperarRespostas(pagina);
    assert.match(await pagina.locator("#barra-demo").innerText(), /Profissional · Joana/);
    await verTexto(pagina, "Novo pedido de Mariana 🔧");
    const visivel = await pagina.evaluate(() => {
      const area = document.querySelector("#mensagens").getBoundingClientRect();
      const template = [...document.querySelectorAll("#mensagens .balao-template")].pop().getBoundingClientRect();
      return template.top < area.bottom && template.bottom > area.top;
    });
    assert.ok(visivel, "o pedido aparece ao entrar pelo atalho");
    await pagina.locator("#barra-demo-alternar").click();
    await esperarRespostas(pagina);
    assert.match(await pagina.locator("#barra-demo").innerText(), /Cliente · Mariana/);
    const depois = await foto();
    // A conta da Joana nasce na primeira abertura (N3); as demais não mudam.
    assert.equal(depois.contas, antes.contas);
    assert.equal(depois.pedidos, antes.pedidos);
    assert.equal(depois.cliente, antes.cliente);
  }, { busca: QUARTA });
});

test("vários atendimentos: o painel lista e escolhe qual demonstrar", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Profissional com pedido recebido");
    await pagina.locator("#campo").fill("");
    await digitar(pagina, "Também preciso instalar uma prateleira na sala, sexta de manhã, no Centro");
    await tocar(pagina, /^Pedir (à|ao) /);
    await abrirPainel(pagina);
    const seletor = painel(pagina).getByLabel("Escolher outro atendimento");
    await demo.revelar(seletor);
    const opcoes = await seletor.locator("option").allInnerTexts();
    assert.ok(opcoes.length >= 2, "dois atendimentos na lista");
    assert.ok(opcoes.some((texto) => /Mariana → Joana · torneira/.test(texto)));
    const joana = await seletor.locator("option", { hasText: "Joana" }).getAttribute("value");
    await seletor.selectOption(joana);
    await esperarRespostas(pagina);
    assert.match(await painel(pagina).locator(".cartao-atendimento").innerText(), /Mariana Alves pediu para a Joana Prado/);
    await fecharPainel(pagina);
    await pagina.locator("#barra-demo-alternar").click();
    await esperarRespostas(pagina);
    assert.match(await pagina.locator("#barra-demo").innerText(), /Profissional · Joana/);
  }, { busca: QUARTA, largura: 1280, altura: 860 });
});

test("desktop: o painel abre ao lado da moldura, sem cobrir o WhatsApp, e fecha por Esc e por clique fora", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await abrirPainel(pagina);
    const moldura = await pagina.locator("#moldura").boundingBox();
    const caixa = await painel(pagina).boundingBox();
    assert.ok(caixa.x >= moldura.x + moldura.width - 1, "painel à direita da moldura");
    assert.ok(moldura.width >= 480, "a conversa continua larga");
    await pagina.keyboard.press("Escape");
    await painel(pagina).waitFor({ state: "hidden" });
    assert.equal(await painel(pagina).isVisible(), false, "Esc fecha");
    await abrirPainel(pagina);
    await pagina.locator("#mensagens").click({ position: { x: 20, y: 20 } });
    assert.equal(await painel(pagina).isVisible(), false, "clique fora fecha");
    assert.equal(await pagina.locator(".demo-barra").count(), 0, "a barra de três linhas da v3 não existe mais");
    const alturaFaixa = (await pagina.locator("#barra-demo").boundingBox()).height;
    assert.ok(alturaFaixa <= 40, "linha única acima da moldura");
  }, { busca: QUARTA, largura: 1280, altura: 860 });
});

test("cadastro com digitação real: apagar, erro ao sair, corrigir, Enter avança e o Footer fica visível", async () => {
  await abrir(async (pagina) => {
    await digitar(pagina, REFERENCIA);
    await tocar(pagina, "Pedir à Lia");
    await abrirFlow(pagina, "Fazer cadastro");
    const f = flow(pagina);
    const nome = f.getByLabel("Nome", { exact: true });
    assert.equal(await nome.getAttribute("autocapitalize"), "words");
    assert.equal(await f.getByLabel("E-mail", { exact: true }).getAttribute("type"), "email");
    await nome.click();
    await nome.press("Control+A");
    await nome.press("Backspace");
    await pagina.keyboard.type("B");
    await nome.press("Tab");
    assert.equal(await f.locator("#flow-campo-nome-erro").innerText(), "Digite seu nome");
    assert.equal(await nome.getAttribute("aria-invalid"), "true");
    await nome.click();
    await nome.press("End");
    await pagina.keyboard.type("runa Teixeira");
    assert.equal(await f.locator("#flow-campo-nome-erro").isHidden(), true, "editar limpa o erro");
    await nome.press("Enter");
    assert.equal(await pagina.evaluate(() => document.activeElement.id), "flow-campo-email", "Enter vai para o próximo campo");
    await pagina.keyboard.type("bruna@exemplo");
    await f.getByLabel("Senha", { exact: true }).fill(SENHA_TESTE);
    await f.getByLabel("Confirme a senha", { exact: true }).fill(SENHA_TESTE);
    await f.getByLabel("Li e aceito os termos e a privacidade").check();
    await f.getByRole("button", { name: "Criar conta e enviar pedido", exact: true }).click();
    assert.equal(await pagina.evaluate(() => document.activeElement.id), "flow-campo-email", "foco no primeiro campo inválido");
    assert.equal(await f.locator("#flow-campo-email-erro").innerText(), "E-mail inválido");
    await f.getByLabel("E-mail", { exact: true }).fill("bruna.ficticia@exemplo.com");
    await f.getByLabel("Ponto de referência").fill("portão verde, casa 2");
    const rodape = await f.locator(".flow-botao-principal").boundingBox();
    assert.ok(rodape.y + rodape.height <= 812, "Footer visível");
    await rodapeFlow(pagina, "Criar conta e enviar pedido");
    await fecharCodigo(pagina);
    await verTexto(pagina, "Bruna Teixeira · Caxias do Sul");
    await verTexto(pagina, /Pronto, Bruna\./);
    // V5 (D5): nome e e-mail fictícios ficam guardados com ciência; senha e ponto de referência, nunca.
    const gravado = await guardado(pagina);
    for (const proibido of [SENHA_TESTE, "portão verde"]) assert.ok(!gravado.includes(proibido), `não guarda ${proibido}`);
    await recarregar(pagina);
    await esperarRespostas(pagina);
    await digitar(pagina, "meus dados");
    await abrirFlow(pagina, "Abrir minha conta");
    await flow(pagina).getByRole("button", { name: /Meus dados/ }).click();
    assert.equal(await flow(pagina).getByLabel("Nome", { exact: true }).inputValue(), "Bruna Teixeira", "depois de recarregar, o nome digitado continua");
    await verTextoEm(flow(pagina), /E-mail de acesso: bruna\.ficticia@exemplo\.com/);
  }, { busca: QUARTA });
});

for (const sistema of ["light", "dark"]) {
  test(`tema claro, escuro e automático com o sistema ${sistema === "light" ? "claro" : "escuro"}`, async () => {
    await abrir(async (pagina) => {
      await digitar(pagina, REFERENCIA);
      const cores = async () => pagina.evaluate(() => ({
        tema: document.documentElement.getAttribute("data-tema"),
        conversa: getComputedStyle(document.querySelector(".area-mensagens")).backgroundColor,
        cabecalho: getComputedStyle(document.querySelector(".cabecalho")).backgroundColor,
        painel: getComputedStyle(document.querySelector("#demo-painel")).backgroundColor,
      }));
      const claro = { conversa: "rgb(239, 234, 226)", cabecalho: "rgb(255, 255, 255)", painel: "rgb(246, 247, 248)", flow: "rgb(255, 255, 255)", perfil: "rgb(240, 242, 245)" };
      const escuro = { conversa: "rgb(11, 20, 26)", cabecalho: "rgb(32, 44, 51)", painel: "rgb(22, 29, 34)", flow: "rgb(17, 27, 33)", perfil: "rgb(11, 20, 26)" };
      await tocar(pagina, "Pedir à Lia");
      for (const [modo, rotulo, esperado] of [["claro", "Claro", claro], ["escuro", "Escuro", escuro], ["auto", "Automático", sistema === "dark" ? escuro : claro]]) {
        await abrirPainel(pagina);
        await (await demo.botao(pagina, rotulo)).click();
        const valor = await cores();
        assert.equal(valor.tema, modo === "auto" ? null : modo);
        for (const chave of ["conversa", "cabecalho", "painel"]) assert.equal(valor[chave], esperado[chave], `${modo}: ${chave}`);
        await fecharPainel(pagina);
        await abrirFlow(pagina, "Fazer cadastro");
        assert.equal(await pagina.evaluate(() => getComputedStyle(document.querySelector("#flow")).backgroundColor), esperado.flow, `${modo}: Flow`);
        await flow(pagina).getByRole("button", { name: "Fechar" }).click();
        await pagina.waitForFunction(() => !document.querySelector("#flow").open);
        await esperarRespostas(pagina);
        await botao(pagina, "Dados de Seu Zé").click();
        assert.equal(await pagina.evaluate(() => getComputedStyle(document.querySelector("#perfil")).backgroundColor), esperado.perfil, `${modo}: perfil`);
        await pagina.locator("#perfil").getByRole("button", { name: "Voltar à conversa" }).click();
        await botao(pagina, "Voltar para as conversas").click();
        assert.equal(await pagina.evaluate(() => getComputedStyle(document.querySelector("#tela-lista")).backgroundColor), esperado.flow, `${modo}: lista de conversas`);
        await pagina.getByRole("button", { name: /^Seu Zé\./ }).click();
      }
      await abrirPainel(pagina);
      await (await demo.botao(pagina, "Escuro")).click();
      await recarregar(pagina);
      assert.equal(await pagina.evaluate(() => document.documentElement.getAttribute("data-tema")), "escuro", "a escolha de tema volta depois de recarregar");
    }, { esquema: sistema, busca: QUARTA });
  });
}

test("Encerrar teste apaga tudo, inclusive o tema e o que foi digitado, e volta ao início", async () => {
  await abrir(async (pagina) => {
    await abrirPainel(pagina);
    await (await demo.botao(pagina, "Escuro")).click();
    await fecharPainel(pagina);
    await cenario(pagina, "Profissional com pedido recebido");
    await controleDemo(pagina, "Encerrar teste");
    await Promise.all([pagina.waitForEvent("load"), pagina.locator("#confirmar").getByRole("button", { name: "Encerrar teste" }).click()]);
    await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    const estado = await pagina.evaluate(() => ({
      tema: document.documentElement.getAttribute("data-tema"),
      perfil: window.SeuZe.app.sessao().aparelho.perfilCliente,
      mensagens: document.querySelectorAll("#mensagens .linha").length,
    }));
    assert.deepEqual(estado, { tema: null, perfil: "bruno", mensagens: 0 });
  }, { busca: QUARTA });
});

test("controles compactos acessíveis pelo teclado: Demo abre, foco entra no painel, Esc fecha e devolve o foco", async () => {
  await abrir(async (pagina) => {
    const demo = pagina.locator("#barra-demo-abrir");
    const menu = painel(pagina);
    const avancado = menu.locator("#demo-avancado");

    async function abrirPeloTeclado() {
      await demo.focus();
      await pagina.keyboard.press("Enter");
      await menu.waitFor();
      assert.equal(await demo.getAttribute("aria-expanded"), "true");
      assert.ok(await pagina.evaluate(() =>
        document.querySelector("#demo-painel").contains(document.activeElement)
      ));
    }

    async function abrirFerramentas() {
      if (!(await avancado.evaluate(el => el.open))) {
        await avancado.locator(":scope > summary").focus();
        await pagina.keyboard.press("Enter");
      }
      assert.equal(await avancado.evaluate(el => el.open), true);
    }

    async function escolher(nome, perspectiva) {
      await menu.getByRole("button", { name: nome, exact: true }).focus();
      await pagina.keyboard.press("Enter");
      assert.equal(await pagina.evaluate(() => window.SeuZe.app.perspectiva()), perspectiva);
      await menu.waitFor({ state: "hidden" });
    }

    assert.equal(await demo.getAttribute("aria-haspopup"), "dialog");
    await abrirPeloTeclado();
    assert.equal(await menu.getAttribute("aria-labelledby"), "demo-painel-titulo");

    for (const nome of ["Cliente", "Profissional"]) {
      assert.ok(["true", "false"].includes(await menu.getByRole("button", { name: nome, exact: true }).getAttribute("aria-pressed")));
    }

    const contas = menu.locator("#demo-contas");
    assert.equal(await contas.evaluate((el) => el.open), false);
    assert.equal(await menu.locator("#demo-perfil-select").isVisible(), false);
    assert.equal(await menu.locator(".demo-filtros, .lista-perfis").count(), 0);
    assert.equal(await avancado.evaluate(el => el.open), false);

    for (const nome of ["Operação ZeTech", "Avançar 24 h", "Exportar eventos (CSV)", "Claro", "Restaurar demonstração", /^Demonstração principal/]) {
      assert.equal(await menu.getByRole("button", { name: nome, exact: typeof nome === "string" }).isVisible(), false);
    }

    await contas.locator("summary").focus();
    await pagina.keyboard.press("Enter");
    assert.equal(await contas.evaluate((el) => el.open), true);
    assert.ok(await menu.locator("#demo-perfil-select").isVisible());
    await contas.locator("summary").focus();
    await pagina.keyboard.press("Enter");
    assert.equal(await contas.evaluate((el) => el.open), false);

    await abrirFerramentas();

    await menu.locator("#demo-cenarios > summary").focus();
    await pagina.keyboard.press("Enter");
    assert.ok(await menu.locator("#demo-cenario").isVisible());
    assert.equal(await menu.getByRole("button", { name: "Exportar eventos (CSV)" }).isVisible(), false);
    assert.equal(await menu.getByRole("button", { name: "Operação ZeTech", exact: true }).getAttribute("aria-pressed"), "false");

    await escolher("Profissional", "profissional");

    await abrirPeloTeclado();
    await abrirFerramentas();
    await escolher("Operação ZeTech", "operacao");
    assert.ok(await pagina.locator("#tela-operacao").isVisible());

    await abrirPeloTeclado();
    await escolher("Cliente", "cliente");

    await abrirPeloTeclado();
    await pagina.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    assert.equal(await menu.isVisible(), false);
    assert.equal(await pagina.evaluate(() => document.activeElement.id), "barra-demo-abrir");
    assert.equal(await demo.getAttribute("aria-expanded"), "false");
  }, { busca: QUARTA });
});

test("recarregar na perspectiva do profissional retoma o pedido dele", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Profissional com pedido recebido");
    await pagina.locator("#barra-demo-alternar").click();
    await esperarRespostas(pagina);
    await pagina.reload();
    await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    await esperarRespostas(pagina);
    assert.match(await pagina.locator("#barra-demo").innerText(), /Profissional · Joana/);
    await verTexto(pagina, /Mariana/);
    await tocar(pagina, "Aceitar");
    assert.equal(await estadoDoPedido(pagina, "h2"), "accepted");
  }, { busca: QUARTA });
});


test("A08: uma transação interrompida preserva a V4 e a migração termina ao recarregar", async () => {
  await abrir(async (pagina) => {
    assert.equal(await pagina.evaluate(() => localStorage.getItem("seuze.v4") !== null), true);
    assert.equal(await pagina.evaluate(() => window.SeuZe.app.sessao().aparelho.tema), "escuro");
    await recarregar(pagina);
    assert.equal(await pagina.evaluate(() => localStorage.getItem("seuze.v4")), null);
    const dados = JSON.parse(await guardado(pagina))[0];
    assert.equal(dados.aparelho.tema, "escuro");
    assert.equal(dados.avisos.migracaoV4, true);
    assert.deepEqual(dados.financeiro.lancamentos, []);
  }, { http: true, preparar: () => {
    if (sessionStorage.getItem("ensaio-migracao")) return;
    sessionStorage.setItem("ensaio-migracao", "1");
    localStorage.setItem("seuze.v4", JSON.stringify({ versao: 1, aparelho: { tema: "escuro" } }));
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const resultado = put.apply(this, args);
      if (this.name === "rodadas") this.transaction.abort();
      return resultado;
    };
  } });
});

test("A05: após recargas, o provedor retoma o pagamento, o reenvio de repasse e o estorno", async () => {
  await abrir(async (pagina) => {
    const fin = () => pagina.evaluate(() => window.SeuZe.app.sessao().financeiro);
    const avancar = async () => {
      for (let i = 0; i < 5; i += 1) {
        await pagina.evaluate(() => window.SeuZe.app.gravado());
        await pagina.clock.runFor(1400);
      }
      await esperarRespostas(pagina);
    };
    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await tocar(pagina, "Está certo");
    await controleDemo(pagina, "Pausar confirmações");
    await tocar(pagina, "Ver pagamento");
    await tocar(pagina, "Pagar com Pix");
    await recarregar(pagina);
    await avancar();
    assert.equal(Object.values((await fin()).cobrancas)[0].estado, "pendente");
    await controleDemo(pagina, "Falhar pagamento");
    await avancar();
    assert.equal(Object.values((await fin()).cobrancas)[0].estado, "falhou");
    await recarregar(pagina);
    await esperarRespostas(pagina);
    await tocar(pagina, "Ver pagamento");
    await tocar(pagina, "Gerar novo código");
    await controleDemo(pagina, "Falhar repasse");
    await tocar(pagina, "Ver pagamento");
    await tocar(pagina, "Pagar com Pix");
    await avancar();
    await recarregar(pagina);
    assert.equal(Object.values((await fin()).repasses)[0].estado, "falhou");
    await controleDemo(pagina, "Confirmar normalmente");
    await controleDemo(pagina, "Operação ZeTech");
    await tocar(pagina, "Reenviar repasse");
    await avancar();
    assert.equal(Object.values((await fin()).repasses)[0].estado, "confirmado");
    await controleDemo(pagina, "Cliente");
    await digitar(pagina, "quero pedir estorno");
    await tocar(pagina, "Solicitar análise");
    await controleDemo(pagina, "Operação ZeTech");
    await tocar(pagina, "Aprovar devolução");
    await avancar();
    await recarregar(pagina);
    const resultado = await fin();
    assert.equal(Object.values(resultado.estornos)[0].estado, "estornado");
    assert.equal(resultado.lancamentos.filter((l) => l.tipo === "repasse").length, 1);
    assert.equal(Object.values(resultado.divergencias)[0].tipo, "estorno_pos_repasse");
    await tocar(pagina, "Marcar conciliada");
    assert.equal(Object.values((await fin()).divergencias)[0].estado, "resolvida");
  }, { http: true, busca: QUARTA });
});


test("A06: renovar o Pro preserva a reserva e o padrão de quatro semanas após recarga", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Mudança de agenda com reserva");
    await digitar(pagina, "quero saber do plano Pro");
    await tocar(pagina, "Assinar");
    async function pagar() {
      await tocar(pagina, "Ver pagamento");
      await tocar(pagina, "Pagar com Pix");
      await pagina.evaluate(() => window.SeuZe.app.gravado());
      await pagina.clock.runFor(3000);
      await esperarRespostas(pagina);
    }
    await pagar();
    await digitar(pagina, "agenda em lote");
    await tocar(pagina, "Manhãs, seg a sex");
    await verTexto(pagina, /1 compromisso fica fora/);
    await tocar(pagina, "Aplicar");
    await digitar(pagina, "cancelar o plano");
    await digitar(pagina, "renovar o plano");
    await pagar();
    await recarregar(pagina);
    const sessao = await pagina.evaluate(() => window.SeuZe.app.sessao());
    const periodos = Object.values(sessao.assinaturas.lista);
    assert.equal(periodos.length, 2);
    assert.equal(periodos[1].inicio, periodos[0].fim);
    assert.equal(sessao.financeiro.lancamentos.filter((l) => l.tipo === "mensalidade_recebida").length, 2);
    assert.equal(sessao.agenda.ajustes.h4.lote.ate, "2026-12-30");
    assert.equal(sessao.pedidos.filter((p) => p.estado === "reserved").length, 1);
  }, { http: true, busca: QUARTA });
});

test("V6-05: pagamento do Pro retoma na mesma conta após recarga e sessão expirada", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Mudança de agenda com reserva");
    await digitar(pagina, "Quero assinar o Pro");
    await tocar(pagina, "Assinar");
    const cobrancas = () => pagina.evaluate(() => Object.values(SeuZe.app.sessao().financeiro.cobrancas).filter(c => c.finalidade === "assinatura"));
    const [original] = await cobrancas();
    await recarregar(pagina);
    await controleDemo(pagina, "Expirar sessão agora");
    await digitar(pagina, "Minha assinatura está ativa?");
    assert.equal(await botao(pagina, "Entrar").last().isVisible(), true);
    assert.equal(await botao(pagina, "Ver pagamento").count(), 0);
    await restaurarAcesso(pagina);
    await controleDemo(pagina, "Pausar confirmações");
    await tocar(pagina, "Ver pagamento");
    await verTextoEm(pagina.locator("#folha"), "Mensalidade do Plano Pro");
    await tocar(pagina, "Pagar com Pix");
    await recarregar(pagina);
    await digitar(pagina, "Minha assinatura está ativa?");
    await verTexto(pagina, /Pagamento enviado\. Aguardando confirmação\./);
    await tocar(pagina, "Ver pagamento");
    await verTextoEm(pagina.locator("#folha"), /Aguardando confirmação/);
    assert.equal(await botao(pagina, "Pagar com Pix").count(), 0);
    await pagina.locator("#folha").getByRole("button", { name: "Fechar" }).click();
    await controleDemo(pagina, "Confirmar normalmente");
    await pagina.clock.runFor(3000);
    await pagina.waitForFunction(() => Object.values(SeuZe.app.sessao().assinaturas.lista).some(a => a.estado === "ativa"));
    await recarregar(pagina);
    await digitar(pagina, "Quando meu plano vence?");
    await verTexto(pagina, /Plano Pro está ativo até/);
    assert.deepEqual((await cobrancas()).map(c => c.id), [original.id]);
    assert.equal(await pagina.evaluate(() => SeuZe.app.sessao().financeiro.lancamentos.filter(l => l.tipo === "mensalidade_recebida").length), 1);

  }, { http: true, busca: QUARTA });
});

test("A12: a Operação mantém filas e botões acessíveis com ampliação de 200%", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await registrarContestacao(pagina);
    await tocar(pagina, "Pedir ajuda");
    await controleDemo(pagina, "Operação ZeTech");
    await pagina.evaluate(() => { document.documentElement.style.zoom = "2"; });
    const tela = pagina.locator("#tela-operacao");
    await tela.getByLabel("Justificativa").selectOption("conciliacao");
    await tela.getByRole("button", { name: "Registrar manifestação" }).focus();
    await pagina.keyboard.press("Enter");
    await esperarRespostas(pagina);
    await verTextoEm(tela, /Em análise/);
    await verTextoEm(tela, /Acompanhamento da ZeTech/);
    assert.ok(await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }, { http: true, largura: 1280, altura: 860, busca: QUARTA });
});


test("A11: o CSV registra ajuda e abandono e mede o tempo ativo da Operação", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Demonstração principal");
    await digitar(pagina, REFERENCIA);
    await controleDemo(pagina, "Registrar ajuda");
    await controleDemo(pagina, "Abandono por dificuldade");
    await controleDemo(pagina, "Operação ZeTech");
    await pagina.clock.runFor(2100);
    await controleDemo(pagina, "Cliente");
    await recarregar(pagina);
    const eventos = await pagina.evaluate(() => window.SeuZe.app.sessao().eventos);
    const abandono = eventos.find((e) => e.tipo === "abandono");
    assert.equal(abandono.origem, "coordenador");
    assert.equal(abandono.para, "dificuldade");
    assert.ok(eventos.some((e) => e.tipo === "assistencia" && e.origem === "coordenador"));
    assert.ok(eventos.some((e) => e.tipo === "operacao_fim" && e.duracaoMs >= 2100));
    assert.ok(eventos.some((e) => e.tipo === "oferta_exibida" && Number.isFinite(e.monotonoMs) && e.duracaoMs >= 0));
    const csv = await pagina.evaluate(() => window.SeuZe.eventos.exportarCsv(window.SeuZe.app.sessao()));
    assert.match(csv, /instanteMonotonoMs,duracaoMs/);
    assert.doesNotMatch(csv, /@|torneira|Mariana Alves/);
  }, { http: true, busca: QUARTA });
});

test("A05: recarga entre confirmação e liquidação e devolução antes do repasse", async () => {
  await abrir(async (pagina) => {
    await cenario(pagina, "Pós-serviço: valor, pagamento e avaliação");
    await tocar(pagina, "Está certo");
    await tocar(pagina, "Ver pagamento");
    await pagina.clock.pauseAt(new Date(await pagina.evaluate(() => Date.now() + 60000)));
    await pagina.locator("#folha").getByRole("button", { name: "Pagar com Pix" }).click();
    const estado = () => pagina.evaluate(() => window.SeuZe.app.sessao().financeiro);
    const aguardarGravacao = () => pagina.evaluate(() => window.SeuZe.app.gravado());
    await pagina.waitForFunction(() => Object.values(window.SeuZe.app.sessao().financeiro.cobrancas)[0].solicitadaEm != null, null, { polling: 20 });
    await aguardarGravacao();
    await pagina.clock.runFor(1250);
    assert.equal(Object.values((await estado()).cobrancas)[0].estado, "confirmada");
    await recarregar(pagina);
    await pagina.clock.runFor(920);
    await aguardarGravacao();
    assert.equal(Object.values((await estado()).cobrancas)[0].estado, "liquidada");
    // Fixe o estado antes que a recarga e a digitação avancem o relógio do simulador.
    await pagina.locator("#barra-demo-abrir").click();
    await (await demo.botao(pagina, "Pausar confirmações")).click();
    await aguardarGravacao();
    await recarregar(pagina);
    assert.equal(Object.values((await estado()).repasses)[0].estado, "pendente");
    await digitar(pagina, "quero pedir estorno");
    await tocar(pagina, "Solicitar análise");
    assert.equal(Object.values((await estado()).repasses)[0].estado, "bloqueado");
    await controleDemo(pagina, "Operação ZeTech");
    await tocar(pagina, "Aprovar devolução");
    await recarregar(pagina);
    assert.equal(Object.values((await estado()).estornos)[0].estado, "aprovado");
    await controleDemo(pagina, "Confirmar normalmente");
    await pagina.clock.runFor(2000);
    await aguardarGravacao();
    const fin = await estado();
    assert.equal(Object.values(fin.repasses)[0].estado, "cancelado");
    assert.equal(fin.lancamentos.filter((l) => l.tipo === "repasse").length, 0);
    assert.equal(fin.lancamentos.reduce((total, l) => total + l.valor, 0), 0);
  }, { http: true, busca: QUARTA });
});

test("Refinamento: cliente negocia pela conversa e encontra o sinal da revisão após recarregar", async () => {
  await abrir(async pagina => {
    await cenario(pagina, "Demonstração principal");
    await enviarCampo(pagina);
    await tocar(pagina, "Pedir à Lia");
    const id = await pagina.evaluate(() => SeuZe.app.sessao().atualId);
    await controleDemo(pagina, /^Lia Nunes/);
    await tocar(pagina, "Aceitar");
    await controleDemo(pagina, /^Mariana Alves/);
    await tocar(pagina, "Negociar valor");
    await digitar(pagina, "Posso pagar R$ 180?");
    await tocar(pagina, "Enviar proposta");
    await controleDemo(pagina, /^Lia Nunes/);
    await tocar(pagina, "Aceitar R$ 180");
    await controleDemo(pagina, /^Mariana Alves/);
    await recarregar(pagina);
    await tocar(pagina, "Seguir com a reserva");
    await tocar(pagina, "Ver pagamento");
    const folha = pagina.locator("#folha");
    await verTextoEm(folha, "Pagamento de teste. Nenhum dinheiro será movimentado.");
    await verTextoEm(folha.locator(".pagamento-total"), /Sinal: R\$ 36$/);
    assert.equal(await folha.locator("input").count(), 0);
    assert.equal(await folha.getByRole("button", { name: "Pagar com Pix" }).isEnabled(), true);
    assert.equal(await pagina.evaluate(id => SeuZe.app.sessao().pedidos.find(p => p.id === id).estado, id), "accepted");
  }, { http: true, busca: QUARTA });
});

test("V6-11: sinal em 360 × 640 mantém aviso e ações acessíveis por teclado", async () => {
  for (const esquema of ["light", "dark"]) {
    await abrir(async pagina => {
      await cenario(pagina, "Demonstração principal");
      await enviarCampo(pagina);
      await tocar(pagina, "Pedir à Lia");
      await controleDemo(pagina, /^Lia Nunes/);
      await tocar(pagina, "Aceitar");
      await controleDemo(pagina, /^Mariana Alves/);
      await tocar(pagina, "Seguir com a reserva");
      const acionador = botao(pagina, "Ver pagamento").last();
      await acionador.focus();
      await pagina.keyboard.press("Enter");
      const folha = pagina.getByRole("dialog", { name: "Pagamento" });
      await folha.waitFor();
      assert.equal(await folha.getAttribute("aria-describedby"), "pagamento-aviso");
      assert.equal(await folha.locator(":focus").getAttribute("aria-label"), "Fechar");
      assert.equal(await folha.locator(".folha-corpo").evaluate(el => el.scrollTop), 0);
      await verTextoEm(folha.locator("#pagamento-aviso"), "Pagamento de teste. Nenhum dinheiro será movimentado.");
      const ordem = [];
      for (let i = 0; i < 6 && !ordem.includes("Pagar com cartão à vista"); i += 1) {
        await pagina.keyboard.press("Tab");
        const focado = folha.locator(":focus");
        assert.equal(await focado.count(), 1);
        const texto = (await focado.innerText()).trim();
        if (!texto.startsWith("Pagar com")) continue;
        ordem.push(texto);
        assert.ok(await focado.evaluate(el => {
          const botao = el.getBoundingClientRect();
          const area = el.closest(".folha-corpo").getBoundingClientRect();
          return botao.top >= area.top - 1 && botao.bottom <= area.bottom + 1 && botao.bottom <= innerHeight + 1;
        }), texto + " deve caber na região rolável quando recebe foco");
      }
      assert.deepEqual(ordem, ["Pagar com Pix", "Pagar com cartão à vista"]);
      await pagina.keyboard.press("Escape");
      await folha.waitFor({ state: "hidden" });
      assert.equal(await acionador.evaluate(el => el === document.activeElement), true);
    }, { largura: 360, altura: 640, esquema, http: true, busca: QUARTA });
  }
});

test("V6-11: avatar indisponível usa monograma e o canal seguinte mantém a própria foto", async () => {
  await abrir(async pagina => {
    await pagina.route("**/seu-ze-profissional-512.jpg", route => route.fulfill({
      status: 200, contentType: "image/jpeg", body: "imagem inválida para testar o fallback",
    }));
    await tocar(pagina, "Voltar para as conversas");
    await tocar(pagina, "Seu Zé | Prestadores");
    await pagina.getByRole("button", { name: "Dados de Seu Zé | Prestadores", exact: true }).click();
    const avatar = pagina.locator("#perfil .avatar-perfil");
    await pagina.waitForFunction(() => {
      const img = document.querySelector("#perfil .avatar-perfil");
      return img?.naturalWidth > 0 && img.currentSrc.endsWith("/monograma.svg");
    });
    assert.deepEqual(await avatar.evaluate(img => [img.width, img.height]), [132, 132]);
    await tocar(pagina, "Voltar à conversa");
    await tocar(pagina, "Voltar para as conversas");
    await tocar(pagina, "Seu Zé");
    await pagina.waitForFunction(() => {
      const img = document.querySelector(".avatar-cabecalho");
      return img?.naturalWidth > 0 && img.currentSrc.endsWith("/seu-ze-192.webp");
    });
    assert.equal(await pagina.getByRole("button", { name: "Dados de Seu Zé", exact: true }).count(), 1);
  }, { http: true, largura: 375, altura: 812 });
});

test("Refinamento V6-07: aviso e perfil comercial dos dois canais, nos dois temas e nas quatro larguras", async () => {
  for (const esquema of ["light", "dark"]) {
    await abrir(async (pagina) => {
      for (const canal of ["Seu Zé", "Seu Zé | Prestadores"]) {
        if (canal !== "Seu Zé") {
          await tocar(pagina, "Voltar para as conversas");
          await tocar(pagina, canal);
        }
        for (const largura of [320, 375, 412, 1280]) {
          await pagina.setViewportSize({ width: largura, height: largura === 1280 ? 860 : 812 });
          const aviso = pagina.locator(".inicio-conversa");
          assert.equal(await aviso.count(), 1);
          await aviso.scrollIntoViewIfNeeded();
          assert.equal(await aviso.innerText(), "Demonstração. Sem contratações ou cobranças reais.");
          const visual = await aviso.evaluate(el => {
            const caixa = el.getBoundingClientRect();
            const area = el.parentElement.getBoundingClientRect();
            const seguinte = el.nextElementSibling?.getBoundingClientRect();
            const estilo = getComputedStyle(el);
            function luminancia(rgb) {
              const canais = rgb.match(/\d+/g).slice(0, 3).map(n => Number(n) / 255)
                .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
              return canais[0] * .2126 + canais[1] * .7152 + canais[2] * .0722;
            }
            const cores = [estilo.color, estilo.backgroundColor].map(luminancia).sort((a, b) => a - b);
            return { centro: Math.abs((caixa.left + caixa.right) - (area.left + area.right)),
              contraste: (cores[1] + .05) / (cores[0] + .05), cabe: el.scrollWidth === el.clientWidth && caixa.width < area.width,
              semSobreposicao: !seguinte || caixa.bottom <= seguinte.top };
          });
          assert.ok(visual.centro < 18 && visual.contraste >= 4.5 && visual.cabe && visual.semSobreposicao, JSON.stringify(visual));
          await pagina.getByRole("button", { name: `Dados de ${canal}`, exact: true }).click();
          const sobre = pagina.locator("#perfil .perfil-sobre");
          assert.match(await sobre.innerText(), canal === "Seu Zé" ? /profissionais.*casa[\s\S]*orçamento/ : /negocie valores[\s\S]*agenda[\s\S]*ganhos/);
          assert.doesNotMatch(await sobre.innerText(), /demonstração|simulação|navegador/i);
          const privacidade = pagina.locator("#perfil .perfil-privacidade");
          assert.equal(await privacidade.evaluate(el => el.open), false);
          await privacidade.locator("summary").click();
          assert.match(await privacidade.innerText(), /Use dados fictícios[\s\S]*Excluir meus dados/);
          assert.ok(await sobre.evaluate(el => getComputedStyle(el).backgroundColor === getComputedStyle(el.previousElementSibling).backgroundColor && el.scrollWidth === el.clientWidth));
          assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), largura);
          await pagina.locator("#perfil").getByRole("button", { name: "Voltar à conversa" }).click();
        }
      }
    }, { esquema });
  }
});
