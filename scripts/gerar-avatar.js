"use strict";

// Gera os PNGs do avatar monograma (192 e 512 px) a partir de public/assets/avatar/monograma.svg.
// Uso: node scripts/gerar-avatar.js (requer Playwright instalado só para esta tarefa).
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { chromium } = require("playwright");

(async () => {
  const pasta = resolve(__dirname, "../public/assets/avatar");
  const svg = await readFile(resolve(pasta, "monograma.svg"), "utf8");
  const navegador = await chromium.launch();
  try {
    for (const tamanho of [192, 512]) {
      const pagina = await navegador.newPage({ viewport: { width: tamanho, height: tamanho } });
      await pagina.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${tamanho}px;height:${tamanho}px;display:block}</style>${svg}`);
      await pagina.locator("svg").screenshot({ path: resolve(pasta, `avatar-${tamanho}.png`), omitBackground: true });
      await pagina.close();
    }
  } finally {
    await navegador.close();
  }
})();
