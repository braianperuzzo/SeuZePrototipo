"use strict";

/*
 * Métricas de fluxo (v3, seção 13.5, repetidas na v4, seção 14.5). Percorre as
 * três jornadas da seção 5.10 da v3 na interface, a 375 x 812, contando ações
 * reais (cada toque, preenchimento e envio) e mensagens do Seu Zé no DOM.
 * Na v4, acrescenta a jornada completa da seção 5.3 (cliente, atalho ⇄,
 * profissional, confirmação, serviço e avaliação) em toques, contando também
 * os da demonstração. Imprime os números e compara com a v3 e a v2.
 * V5: o cadastro passa a pedir e-mail, senha e confirmação e mostra o código
 * de recuperação uma vez (D5); o fechamento ganha a aprovação do valor e o
 * pagamento de teste (D1 e D2). As referências da V5 registram esses passos.
 * Execução: node --test tests/browser/metricas.test.js
 */
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { after, before, test } = require("node:test");
const { pathToFileURL } = require("node:url");
const playwright = require("playwright");

const url = `${pathToFileURL(resolve(__dirname, "../../public/index.html")).href}?relogio=2026-12-02T10:00`;
const REFERENCIA = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro de Caxias do Sul e queria amanhã à tarde.";
const SENHA_TESTE = "Vento leve sobre a serra! 2026";
// Referências da seção 5.10 (não são metas absolutas) e linha de base da v2 medida na etapa 0.
// V5: "Novo" ganha e-mail, senha, confirmação e o "Anotei" do código (+4 ações; D5, sem PIN atribuído).
const REFERENCIAS = {
  "Recorrente, sessão válida": { acoes: 3, mensagens: 4 },
  "Recorrente, sessão expirada": { acoes: 6, mensagens: 5 },
  Novo: { acoes: 10, mensagens: 6 },
};
// Jornadas que criam conta com senha não se comparam com a v2, que não tinha contas.
const COM_CADASTRO = new Set(["Novo"]);
const LINHA_DE_BASE_V2 = { acoes: 8, mensagens: 13 };
// v3 medida em docs/decisoes-v3.md (mesmas jornadas, mesma mensagem).
const V3 = { "Recorrente, sessão válida": { acoes: 3, mensagens: 4 }, "Recorrente, sessão expirada": { acoes: 6, mensagens: 5 }, Novo: { acoes: 6, mensagens: 6 } };

let navegador;
const resultados = [];
const completas = [];

before(async () => { navegador = await playwright.chromium.launch(); });
after(async () => {
  await navegador.close();
  const linhas = ["Métricas de fluxo (5.10), mensagem de referência até a confirmação:"];
  for (const { jornada, acoes, mensagens } of resultados) {
    const ref = REFERENCIAS[jornada];
    linhas.push(`  ${jornada}: ${acoes} ações (referência ${ref.acoes}; v3 ${V3[jornada].acoes}), ${mensagens} mensagens do Seu Zé (referência até ${ref.mensagens}; v3 ${V3[jornada].mensagens})`);
  }
  linhas.push(`  Linha de base da v2 (jornada única, sem contas): ${LINHA_DE_BASE_V2.acoes} ações, ${LINHA_DE_BASE_V2.mensagens} mensagens`);
  linhas.push("Jornada completa da seção 5.3 (até a avaliação), em toques:");
  for (const item of completas) {
    linhas.push(`  ${item.nome}: ${item.total} toques (${item.cliente} do cliente, ${item.profissional} do profissional, ${item.demo} da demonstração)`);
  }
  linhas.push("  Na v3 a troca de lado era só pelo painel (Quem está usando) e existia só para a Lia e o Carlos; pedidos para os demais profissionais não apareciam em lugar nenhum (C3).");
  console.log(linhas.join("\n"));
});

async function jornada(nome, preparar, percorrer) {
  const contexto = await navegador.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
  const pagina = await contexto.newPage();
  await pagina.clock.install({ time: new Date("2026-12-02T10:00:00") });
  await pagina.goto(url);
  await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
  const esperar = async () => {
    for (let volta = 0; volta < 40; volta += 1) {
      await pagina.waitForTimeout(15);
      if (await pagina.evaluate(() => window.SeuZe.app.filasVazias())) break;
      await pagina.clock.runFor(1500);
    }
    await pagina.clock.runFor(500);
  };
  // Controles de demonstração não contam: representam o outro aparelho ou o preparo da apresentação.
  const demo = async (rotulo) => {
    const painel = pagina.locator("#demo-painel");
    if (!(await painel.isVisible())) await pagina.locator("#barra-demo-abrir").click();
    const seletor = painel.locator("#demo-perfil-select");
    const opcoes = await seletor.locator("option").evaluateAll((itens) => itens.map((item) => ({ valor: item.value, texto: item.textContent })));
    const perfil = opcoes.find((item) => item.valor && (typeof rotulo === "string" ? item.texto === rotulo || item.texto.startsWith(`${rotulo} ·`) : rotulo.test(item.texto)));
    if (perfil) {
      const contas = painel.locator("#demo-contas");
      if (!(await contas.evaluate((item) => item.open))) await contas.locator("summary").click();
      await seletor.selectOption(perfil.valor);
      await esperar();
      if (await painel.isVisible()) await painel.getByRole("button", { name: "Fechar controles de demonstração" }).click();
      return;
    }
    const alvo = painel.getByRole("button", { name: rotulo }).first();
    if (!(await alvo.isVisible())) await painel.locator("#demo-avancado summary").click();
    await alvo.click();
    await esperar();
    if (await painel.isVisible()) await painel.getByRole("button", { name: "Fechar controles de demonstração" }).click();
  };
  let acoes = 0;
  // Mensagens já na tela quando a preparação termina (avisos de retomada) não entram na conta.
  let mensagensAntes = 0;
  const conta = {
    async enviar(texto) {
      await pagina.locator("#campo").fill(texto);
      await pagina.locator("#campo").press("Enter");
      acoes += 1;
      await esperar();
    },
    async tocar(rotulo) {
      await pagina.getByRole("button", { name: rotulo, exact: true }).last().click();
      acoes += 1;
      await esperar();
    },
    async marcar(rotulo) {
      await pagina.locator("#flow").getByLabel(rotulo).check();
      acoes += 1;
    },
    async preencher(rotulo, valor) {
      await pagina.locator("#flow").getByLabel(rotulo, { exact: true }).fill(valor);
      acoes += 1;
    },
    async rodape(rotulo) {
      await pagina.locator("#flow").getByRole("button", { name: rotulo, exact: true }).click();
      acoes += 1;
      await pagina.waitForFunction(() => { const b = document.querySelector("#flow .flow-botao-principal"); return !document.querySelector("#flow").open || !b || b.getAttribute("aria-busy") !== "true"; }, null, { timeout: 15000 });
      await esperar();
    },
    async anotei() {
      await pagina.locator("#confirmar").getByRole("button", { name: "Anotei" }).click({ timeout: 15000 });
      acoes += 1;
      await esperar();
    },
    demo,
    async zerar() {
      acoes = 0;
      mensagensAntes = await pagina.locator("#mensagens .linha-entrada").count();
    },
  };
  await preparar(conta);
  await percorrer(conta);
  const mensagens = (await pagina.locator("#mensagens .linha-entrada").count()) - mensagensAntes;
  const confirmado = await pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.some((pedido) => pedido.estado === "reserved"));
  await contexto.close();
  assert.ok(confirmado, `${nome}: jornada terminou confirmada`);
  resultados.push({ jornada: nome, acoes, mensagens });
  return { acoes, mensagens };
}

function conferir(nome, medido) {
  const ref = REFERENCIAS[nome];
  assert.ok(medido.acoes <= ref.acoes, `${nome}: ${medido.acoes} ações, referência ${ref.acoes} (sem justificativa registrada)`);
  assert.ok(medido.mensagens <= ref.mensagens, `${nome}: ${medido.mensagens} mensagens, referência ${ref.mensagens}`);
  if (!COM_CADASTRO.has(nome)) assert.ok(medido.acoes < LINHA_DE_BASE_V2.acoes && medido.mensagens < LINHA_DE_BASE_V2.mensagens, `${nome}: menos que a v2`);
  else assert.ok(medido.mensagens < LINHA_DE_BASE_V2.mensagens, `${nome}: menos mensagens que a v2`);
}

test("recorrente com sessão válida", async () => {
  const medido = await jornada("Recorrente, sessão válida", (c) => c.demo(/^Mariana Alves/), async (c) => {
    await c.enviar(REFERENCIA);
    await c.tocar("Pedir à Joana");
    await c.demo("Continuar conversa");
    await c.tocar("Confirmar");
  });
  conferir("Recorrente, sessão válida", medido);
});

test("recorrente com sessão expirada", async () => {
  // V5 (D5): conta de fábrica não tem senha; a preparação cria uma conta com senha, expira a sessão e limpa a tela.
  const medido = await jornada("Recorrente, sessão expirada", async (c) => {
    await c.enviar(REFERENCIA);
    await c.tocar("Pedir à Lia");
    await c.tocar("Fazer cadastro");
    await c.preencher("E-mail", "bruno.teste@exemplo.test");
    await c.preencher("Senha", SENHA_TESTE);
    await c.preencher("Confirme a senha", SENHA_TESTE);
    await c.marcar("Li e aceito os termos e a privacidade");
    await c.rodape("Criar conta e enviar pedido");
    await c.anotei();
    await c.demo("Expirar sessão agora");
    await c.demo("Reiniciar interface");
    await c.zerar();
  }, async (c) => {
    await c.enviar(REFERENCIA);
    await c.tocar("Pedir à Joana");
    await c.tocar("Entrar");
    await c.preencher("Senha", SENHA_TESTE);
    await c.rodape("Entrar");
    await c.demo("Continuar conversa");
    await c.tocar("Confirmar");
  });
  conferir("Recorrente, sessão expirada", medido);
});

test("cliente novo", async () => {
  const medido = await jornada("Novo", async () => {}, async (c) => {
    await c.enviar(REFERENCIA);
    await c.tocar("Pedir à Joana");
    await c.tocar("Fazer cadastro");
    await c.preencher("E-mail", "bruno.teste@exemplo.test");
    await c.preencher("Senha", SENHA_TESTE);
    await c.preencher("Confirme a senha", SENHA_TESTE);
    await c.marcar("Li e aceito os termos e a privacidade");
    await c.rodape("Criar conta e enviar pedido");
    await c.anotei();
    await c.demo("Continuar conversa");
    await c.tocar("Confirmar");
  });
  conferir("Novo", medido);
});

/*
 * Jornada completa da seção 5.3: só o atalho ⇄, Aceitar, Confirmar e o painel
 * para avançar o relógio. V5 (D7): a sessão segue o relógio real, então avançar
 * o atendimento não pede login; entram o fechamento com aprovação e o pagamento de teste.
 */
async function completa(nome, { preparar, profissional }) {
  const contexto = await navegador.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
  const pagina = await contexto.newPage();
  await pagina.clock.install({ time: new Date("2026-12-02T10:00:00") });
  await pagina.goto(url);
  await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
  const esperar = async () => {
    for (let volta = 0; volta < 40; volta += 1) {
      await pagina.waitForTimeout(15);
      if (await pagina.evaluate(() => window.SeuZe.app.filasVazias())) break;
      await pagina.clock.runFor(1500);
    }
    await pagina.clock.runFor(500);
  };
  const toques = { cliente: 0, profissional: 0, demo: 0 };
  const lado = async () => (await pagina.evaluate(() => window.SeuZe.app.perspectiva()));
  const tocar = async (rotulo, local = pagina, quem = null) => {
    const contaDe = quem || (await lado());
    const alvo = local.getByRole("button", { name: rotulo, exact: typeof rotulo === "string" }).last();
    const avancado = local.locator("#demo-avancado");
    if (!(await alvo.isVisible()) && await avancado.count() && !(await avancado.evaluate((el) => el.open))) await avancado.locator("summary").click();
    await alvo.click();
    toques[contaDe] += 1;
    await esperar();
  };
  const atalho = () => tocar(/^(Abrir conversa|Voltar para)/, pagina.locator("#barra-demo"), "demo");
  const semLogin = async () => {
    assert.equal(await pagina.getByRole("button", { name: "Entrar", exact: true }).count(), 0, "avançar o atendimento não pede login");
  };
  await preparar(pagina, esperar);
  await pagina.locator("#campo").fill(REFERENCIA);
  await pagina.locator("#campo").press("Enter");
  toques.cliente += 1;
  await esperar();
  await tocar(`Pedir ${profissional}`);
  if (await pagina.getByRole("button", { name: "Fazer cadastro", exact: true }).count()) {
    await tocar("Fazer cadastro");
    const f = pagina.locator("#flow");
    await f.getByLabel("E-mail", { exact: true }).fill("bruno.teste@exemplo.test");
    await f.getByLabel("Senha", { exact: true }).fill(SENHA_TESTE);
    await f.getByLabel("Confirme a senha", { exact: true }).fill(SENHA_TESTE);
    await f.getByLabel("Li e aceito os termos e a privacidade").check();
    toques.cliente += 4;
    await tocar("Criar conta e enviar pedido", f);
    await pagina.locator("#confirmar").getByRole("button", { name: "Anotei" }).click({ timeout: 15000 });
    toques.cliente += 1;
    await esperar();
  }
  await atalho();
  await tocar("Aceitar");
  await atalho();
  await tocar("Confirmar");
  await tocar("Menu de Demonstração ▾", pagina, "demo");
  await tocar("Avançar para depois do serviço", pagina.locator("#demo-painel"), "demo");
  if (await pagina.locator("#demo-painel").isVisible()) await tocar("Fechar controles de demonstração", pagina.locator("#demo-painel"), "demo");
  await atalho();
  await tocar("Concluí");
  await semLogin();
  await tocar(/^Manter R\$/);
  await tocar("Só mão de obra");
  await atalho();
  await tocar("Está certo");
  await tocar("Ver pagamento");
  await tocar("Pagar no teste", pagina.locator("#folha"));
  await tocar("Avaliar");
  await pagina.locator("#folha").getByRole("radio", { name: /^5 / }).check();
  toques.cliente += 1;
  await tocar("Enviar", pagina.locator("#folha"));
  await semLogin();
  const avaliado = await pagina.evaluate(() => window.SeuZe.app.sessao().pedidos.some((pedido) => pedido.estado === "completed" && pedido.avaliacao === 5));
  await contexto.close();
  assert.ok(avaliado, `${nome}: terminou avaliado`);
  const total = toques.cliente + toques.profissional + toques.demo;
  completas.push({ nome, total, ...toques });
  return total;
}

test("jornada completa da seção 5.3 com o atalho ⇄, em toques", async () => {
  const abrirPainel = async (pagina, rotulo, esperar) => {
    await pagina.locator("#barra-demo-abrir").click();
    const painel = pagina.locator("#demo-painel");
    const alvo = painel.getByRole("button", { name: rotulo }).first();
    if (!(await alvo.isVisible())) await painel.locator("#demo-avancado summary").click();
    await alvo.click();
    await esperar();
    if (await painel.isVisible()) await painel.getByRole("button", { name: "Fechar controles de demonstração" }).click();
  };
  const novo = await completa("Bruno (novo) com a Joana", { preparar: async () => {}, profissional: "à Joana" });
  const recorrente = await completa("Mariana (sessão ativa) com a Lia", {
    preparar: (pagina, esperar) => abrirPainel(pagina, /^Demonstração principal/, esperar).then(() => pagina.locator("#campo").fill("")), profissional: "à Lia",
  });
  assert.ok(novo <= 30 && recorrente <= 30, `toques: ${novo} e ${recorrente}`);
});
