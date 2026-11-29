"use strict";

/*
 * Métricas de fluxo (seção 13.5). Percorre as três jornadas da seção 5.10 na
 * interface, a 375 x 812, contando ações reais (cada toque, preenchimento e
 * envio) e mensagens do Seu Zé no DOM. Imprime os números, compara com as
 * referências e com a linha de base da v2 (docs/decisoes-v3.md).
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

let navegador;
const resultados = [];

before(async () => { navegador = await playwright.chromium.launch(); });
after(async () => {
  await navegador.close();
  const linhas = ["Métricas de fluxo (5.10), mensagem de referência até a confirmação:"];
  for (const { jornada, acoes, mensagens } of resultados) {
    const ref = REFERENCIAS[jornada];
    linhas.push(`  ${jornada}: ${acoes} ações (referência ${ref.acoes}), ${mensagens} mensagens do Seu Zé (referência até ${ref.mensagens})`);
  }
  linhas.push(`  Linha de base da v2 (jornada única, sem contas): ${LINHA_DE_BASE_V2.acoes} ações, ${LINHA_DE_BASE_V2.mensagens} mensagens`);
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
    await pagina.getByRole("button", { name: "Abrir controles de demonstração" }).click();
    await pagina.locator("#demo-folha").getByRole("button", { name: rotulo }).click();
    await esperar();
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
    await c.demo("Simular resposta do profissional");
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
    await c.demo("Simular resposta do profissional");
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
    await c.demo("Simular resposta do profissional");
    await c.tocar("Confirmar");
  });
  conferir("Novo", medido);
});
