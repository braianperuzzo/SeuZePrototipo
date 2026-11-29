"use strict";

/*
 * Métricas de fluxo (v3, seção 13.5, repetidas na v4, seção 14.5). Percorre as
 * três jornadas da seção 5.10 da v3 na interface, a 375 x 812, contando ações
 * reais (cada toque, preenchimento e envio) e mensagens do Seu Zé no DOM.
 * Na v4, acrescenta a jornada completa da seção 5.3 (cliente, atalho ⇄,
 * profissional, confirmação, serviço e avaliação) em toques, contando também
 * os da demonstração. Imprime os números e compara com a v3 e a v2.
 * Execução: node --test tests/browser/metricas.test.js
 */
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { after, before, test } = require("node:test");
const { pathToFileURL } = require("node:url");
const playwright = require("playwright");

const url = `${pathToFileURL(resolve(__dirname, "../../public/index.html")).href}?relogio=2026-12-02T10:00`;
const REFERENCIA = "Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro e queria amanhã à tarde.";
// Referências da seção 5.10 (não são metas absolutas) e linha de base da v2 medida na etapa 0.
const REFERENCIAS = {
  "Recorrente, sessão válida": { acoes: 3, mensagens: 4 },
  "Recorrente, sessão expirada": { acoes: 6, mensagens: 5 },
  Novo: { acoes: 6, mensagens: 6 },
};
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
    const alvo = painel.getByRole("button", { name: rotulo }).first();
    if (!(await alvo.isVisible())) await painel.locator("#demo-avancado summary").click();
    await alvo.click();
    await esperar();
    if (await painel.isVisible()) await painel.getByRole("button", { name: "Fechar controles de demonstração" }).click();
  };
  let acoes = 0;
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
      await esperar();
    },
    demo,
  };
  await preparar(conta);
  await percorrer(conta);
  const mensagens = await pagina.locator("#mensagens .linha-entrada").count();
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
  assert.ok(medido.acoes < LINHA_DE_BASE_V2.acoes && medido.mensagens < LINHA_DE_BASE_V2.mensagens, `${nome}: menos que a v2`);
}

test("recorrente com sessão válida", async () => {
  const medido = await jornada("Recorrente, sessão válida", (c) => c.demo(/^Mariana Alves/), async (c) => {
    await c.enviar(REFERENCIA);
    await c.tocar("Pedir à Joana");
    await c.demo(/^Simular resposta/);
    await c.tocar("Confirmar");
  });
  conferir("Recorrente, sessão válida", medido);
});

test("recorrente com sessão expirada", async () => {
  const medido = await jornada("Recorrente, sessão expirada", async (c) => {
    await c.demo(/^Mariana Alves/);
    await c.demo("Expirar sessão agora");
  }, async (c) => {
    await c.enviar(REFERENCIA);
    await c.tocar("Pedir à Joana");
    await c.tocar("Entrar");
    await c.preencher("PIN", "2580");
    await c.rodape("Entrar");
    await c.demo(/^Simular resposta/);
    await c.tocar("Confirmar");
  });
  conferir("Recorrente, sessão expirada", medido);
});

test("cliente novo", async () => {
  const medido = await jornada("Novo", async () => {}, async (c) => {
    await c.enviar(REFERENCIA);
    await c.tocar("Pedir à Joana");
    await c.tocar("Fazer cadastro");
    await c.marcar("Li e aceito os termos e a privacidade da demonstração");
    await c.rodape("Criar conta e enviar pedido");
    await c.demo(/^Simular resposta/);
    await c.tocar("Confirmar");
  });
  conferir("Novo", medido);
});

/*
 * Jornada completa da seção 5.3: só o atalho ⇄, Aceitar, Confirmar e o painel
 * para avançar o relógio. Com a sessão de 24 h (N2), a ação depois do serviço
 * pede o PIN de cada lado; esses toques entram na conta.
 */
async function completa(nome, { preparar, profissional, pinCliente }) {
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
    await local.getByRole("button", { name: rotulo, exact: typeof rotulo === "string" }).last().click();
    toques[contaDe] += 1;
    await esperar();
  };
  const atalho = () => tocar(/^(Abrir conversa|Voltar para)/, pagina.locator("#barra-demo"), "demo");
  const pin = async (valor) => {
    if (!(await pagina.getByRole("button", { name: "Entrar", exact: true }).count())) return;
    const quem = await lado();
    await tocar("Entrar", pagina, quem);
    await pagina.locator("#flow").getByLabel("PIN", { exact: true }).fill(valor);
    toques[quem] += 1;
    await tocar("Entrar", pagina.locator("#flow"), quem);
  };
  await preparar(pagina, esperar);
  await pagina.locator("#campo").fill(REFERENCIA);
  await pagina.locator("#campo").press("Enter");
  toques.cliente += 1;
  await esperar();
  await tocar(`Pedir ${profissional}`);
  if (await pagina.getByRole("button", { name: "Fazer cadastro", exact: true }).count()) {
    await tocar("Fazer cadastro");
    await pagina.locator("#flow").getByLabel("Li e aceito os termos e a privacidade da demonstração").check();
    toques.cliente += 1;
    await tocar("Criar conta e enviar pedido", pagina.locator("#flow"));
  }
  await atalho();
  await tocar("Aceitar");
  await atalho();
  await tocar("Confirmar");
  await tocar("Demo ▾", pagina, "demo");
  await tocar("Avançar para depois do serviço", pagina.locator("#demo-painel"), "demo");
  if (await pagina.locator("#demo-painel").isVisible()) await tocar("Fechar controles de demonstração", pagina.locator("#demo-painel"), "demo");
  await atalho();
  await tocar("Concluí");
  await pin(await pagina.evaluate(() => {
    const s = window.SeuZe.app.sessao();
    return window.SeuZe.contasDemo.PINS[window.SeuZe.contasDemo.profissionalIdDe(s.aparelho.perfilProfissional)];
  }));
  await tocar(/^Manter R\$/);
  await atalho();
  await tocar("Deu certo");
  await tocar("Avaliar");
  await pagina.locator("#folha").getByRole("radio", { name: /^5 / }).check();
  toques.cliente += 1;
  await tocar("Enviar", pagina.locator("#folha"));
  await pin(pinCliente || (await pagina.evaluate(() => {
    const s = window.SeuZe.app.sessao();
    return s.contas[window.SeuZe.contasDemo.contaIdDe(s.aparelho.perfilCliente)].pinDemonstracao;
  })));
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
    preparar: (pagina, esperar) => abrirPainel(pagina, /^Demonstração principal/, esperar).then(() => pagina.locator("#campo").fill("")), profissional: "à Lia", pinCliente: "2580",
  });
  assert.ok(novo <= 30 && recorrente <= 30, `toques: ${novo} e ${recorrente}`);
});
