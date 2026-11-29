"use strict";

/*
 * Gera as imagens do avatar do Seu Zé.
 *
 * Com a imagem do personagem fornecida pelo responsável (seção 8.3 da v4):
 *   node scripts/gerar-avatar.js "Retrato 3D de Seu Zé.png"
 * gera, em public/assets/avatar/, seu-ze-1024.webp, seu-ze-512.webp e
 * seu-ze-192.webp, e os ícones da aba favicon-32.png e favicon-192.png.
 * A imagem não é redesenhada: só é reduzida (em etapas, para não perder
 * nitidez), sem recorte, mantendo o enquadramento quadrado original.
 *
 * Sem argumento, gera como antes os PNGs do monograma (192 e 512 px), que
 * continuam como alternativa técnica se o personagem não estiver disponível.
 *
 * Requer Playwright instalado só para esta tarefa; a conversão usa o canvas
 * do Chromium, sem nenhuma requisição de rede.
 */
const { readFile, writeFile } = require("node:fs/promises");
const { resolve, extname } = require("node:path");
const { chromium } = require("playwright");

const pasta = resolve(__dirname, "../public/assets/avatar");

async function monograma(navegador) {
  const svg = await readFile(resolve(pasta, "monograma.svg"), "utf8");
  for (const tamanho of [192, 512]) {
    const pagina = await navegador.newPage({ viewport: { width: tamanho, height: tamanho } });
    await pagina.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${tamanho}px;height:${tamanho}px;display:block}</style>${svg}`);
    await pagina.locator("svg").screenshot({ path: resolve(pasta, `avatar-${tamanho}.png`), omitBackground: true });
    await pagina.close();
  }
}

async function personagem(navegador, entrada) {
  const bytes = await readFile(resolve(entrada));
  const tipo = extname(entrada).toLowerCase() === ".png" ? "image/png" : "image/jpeg";
  const pagina = await navegador.newPage();
  const resultado = await pagina.evaluate(async ({ base64, tipo }) => {
    const imagem = new Image();
    imagem.src = `data:${tipo};base64,${base64}`;
    await imagem.decode();
    const lado = Math.min(imagem.naturalWidth, imagem.naturalHeight);
    // Reduz pela metade até chegar perto do tamanho final (melhor que um salto só).
    function reduzir(alvo) {
      let fonte = document.createElement("canvas");
      fonte.width = lado;
      fonte.height = lado;
      fonte.getContext("2d").drawImage(imagem, (imagem.naturalWidth - lado) / 2, (imagem.naturalHeight - lado) / 2, lado, lado, 0, 0, lado, lado);
      let atual = lado;
      while (atual / 2 >= alvo) {
        const proximo = document.createElement("canvas");
        proximo.width = Math.round(atual / 2);
        proximo.height = proximo.width;
        const contexto = proximo.getContext("2d");
        contexto.imageSmoothingQuality = "high";
        contexto.drawImage(fonte, 0, 0, proximo.width, proximo.height);
        fonte = proximo;
        atual = proximo.width;
      }
      const final = document.createElement("canvas");
      final.width = alvo;
      final.height = alvo;
      const contexto = final.getContext("2d");
      contexto.imageSmoothingQuality = "high";
      contexto.drawImage(fonte, 0, 0, alvo, alvo);
      return final;
    }
    const saidas = {};
    for (const [nome, alvo, formato, qualidade] of [
      ["seu-ze-1024.webp", 1024, "image/webp", 0.86], ["seu-ze-512.webp", 512, "image/webp", 0.86], ["seu-ze-192.webp", 192, "image/webp", 0.9],
      ["favicon-192.png", 192, "image/png"], ["favicon-32.png", 32, "image/png"],
    ]) {
      saidas[nome] = reduzir(Math.min(alvo, lado)).toDataURL(formato, qualidade).split(",")[1];
    }
    return { saidas, lado: [imagem.naturalWidth, imagem.naturalHeight] };
  }, { base64: bytes.toString("base64"), tipo });
  for (const [nome, base64] of Object.entries(resultado.saidas)) {
    await writeFile(resolve(pasta, nome), Buffer.from(base64, "base64"));
  }
  await pagina.close();
  console.log(`Imagem de entrada: ${resultado.lado.join(" x ")} px. Arquivos gerados: ${Object.keys(resultado.saidas).join(", ")}`);
}

(async () => {
  const navegador = await chromium.launch();
  try {
    if (process.argv[2]) await personagem(navegador, process.argv[2]);
    else await monograma(navegador);
  } finally {
    await navegador.close();
  }
})();
