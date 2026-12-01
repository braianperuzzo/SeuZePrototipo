"use strict";

// Percorre os mesmos controles visíveis usados na demonstração. No celular,
// escolher um canal ou uma conta fecha a folha, então cada etapa pode reabri-la.
async function abrir(pagina) {
  const painel = pagina.locator("#demo-painel");
  if (!await painel.isVisible()) await pagina.locator("#barra-demo-abrir").click();
  await painel.waitFor();
  return painel;
}

async function revelar(alvo) {
  const ids = await alvo.evaluate((el) => {
    const fechados = [];
    for (let pai = el.parentElement; pai; pai = pai.parentElement) {
      if (pai.tagName === "DETAILS" && !pai.open) fechados.unshift(pai.id);
    }
    return fechados;
  });
  for (const id of ids) await alvo.page().locator("#" + id + " > summary").click();
  await alvo.waitFor({ state: "visible" });
  return alvo;
}

async function botao(pagina, nome) {
  const painel = await abrir(pagina);
  const padrao = typeof nome === "string" ? new RegExp("^" + nome.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&") + "$") : nome;
  return revelar(painel.locator("button").filter({ hasText: padrao }).first());
}

async function configuracao(pagina, campo, valor) {
  const painel = await abrir(pagina);
  const seletor = await revelar(painel.locator("#demo-" + campo));
  await seletor.selectOption(valor);
}

async function perfil(pagina, nome) {
  const perfis = await pagina.evaluate(() => window.SeuZe.app.estadoDemo().perfis);
  const item = perfis.find(p => [p.nome, p.nomeAtual].some(n => typeof nome === "string" ? n === nome : nome.test(n)));
  if (!item) throw new Error("Conta de demonstração ausente: " + nome);
  let painel = await abrir(pagina);
  const canal = painel.getByRole("button", { name: item.tipo === "cliente" ? "Cliente" : "Profissional", exact: true });
  if (await canal.getAttribute("aria-pressed") !== "true") {
    await canal.click();
    painel = await abrir(pagina);
  }
  const seletor = await revelar(painel.locator("#demo-perfil-select"));
  await seletor.selectOption(item.id);
}

async function cenario(pagina, titulo) {
  const painel = await abrir(pagina);
  const seletor = await revelar(painel.locator("#demo-cenario"));
  const titulos = await seletor.locator("option").allTextContents();
  const nome = titulos.find(t => t === titulo) || titulos.find(t => t.startsWith(titulo));
  if (!nome) throw new Error("Cenário ausente: " + titulo);
  const anterior = await pagina.evaluate(() => window.SeuZe.app.sessao().rodada?.runId);
  await seletor.selectOption({ label: nome });
  const id = await seletor.inputValue();
  await painel.getByRole("button", { name: "Carregar cenário" }).click();
  await pagina.locator("#confirmar").getByRole("button", { name: "Carregar cenário" }).click();
  await pagina.waitForFunction(({ anterior, id }) => {
    const rodada = window.SeuZe.app.sessao().rodada;
    return rodada && rodada.runId !== anterior && rodada.scenarioId === id;
  }, { anterior, id });
}

module.exports = { abrir, revelar, botao, configuracao, perfil, cenario };
