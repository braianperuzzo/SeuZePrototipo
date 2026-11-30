"use strict";

/*
 * Áudio no navegador (V5, D6), com o microfone falso do Chromium: gravar só
 * depois do toque, ouvir, enviar e ver o Seu
 * Zé pedir o texto (sem inventar transcrição). Também confere que o áudio
 * não vai para o IndexedDB.
 * Execução: node --test tests/browser/audio.test.js
 */
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { after, before, test } = require("node:test");
const { pathToFileURL } = require("node:url");
const playwright = require("playwright");

const url = `${pathToFileURL(resolve(__dirname, "../../public/index.html")).href}?relogio=2026-12-02T10:00`;
let navegador;

before(async () => {
  navegador = await playwright.chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
});
after(async () => navegador && navegador.close());

for (const papel of ["cliente", "profissional"]) {
  test(`Microfone de teste no perfil ${papel}: gravar, ouvir e enviar`, async () => {
    const contexto = await navegador.newContext({ viewport: { width: 375, height: 812 }, permissions: ["microphone"] });
    const pagina = await contexto.newPage();
    const erros = [];
    pagina.on("pageerror", (erro) => erros.push(String(erro)));
    pagina.on("console", (mensagem) => { if (mensagem.type() === "error") erros.push(mensagem.text()); });
    await pagina.addInitScript(() => {
      window.SpeechRecognition = class {
        constructor() { throw new Error("O serviço de voz do navegador não deve ser aberto"); }
      };
    });
    await pagina.goto(url);
    await pagina.waitForFunction(() => window.SeuZe && window.SeuZe.app);
    if (papel === "profissional") {
      await pagina.locator("#barra-demo-abrir").click();
      await pagina.locator("#demo-painel").getByRole("button", { name: "Profissional", exact: true }).click();
    }
    await pagina.getByRole("button", { name: "Mensagem de voz" }).click();
    const folha = pagina.locator("#folha");
    await folha.getByText("Gravando áudio").waitFor();
    await pagina.waitForTimeout(800);
    await folha.getByRole("button", { name: "Parar" }).click();
    await folha.getByText("Ouvir antes de enviar").waitFor({ timeout: 5000 });
    assert.equal(await folha.locator("audio").count(), 1);
    await folha.getByRole("button", { name: "Enviar áudio" }).click();
    await pagina.waitForFunction(() => window.SeuZe.app.sessao().mensagens.some((item) => item.autor === "ze" && /áudio/i.test(item.texto)), null, { timeout: 8000 });
    assert.equal(await pagina.locator("#mensagens .audio-mensagem audio").count(), 1, "o áudio aparece na conversa");
    await pagina.evaluate(() => window.SeuZe.app.gravado());
    const guardado = await pagina.evaluate(() => new Promise((ok) => {
      const pedido = indexedDB.open("seuze");
      pedido.onsuccess = () => {
        const leitura = pedido.result.transaction("rodadas").objectStore("rodadas").getAll();
        leitura.onsuccess = () => ok(JSON.stringify(leitura.result));
      };
    }));
    assert.doesNotMatch(guardado, /blob:|audio\/webm/, "o áudio não é guardado");
    assert.deepEqual(erros, []);
    await contexto.close();
  });
}
