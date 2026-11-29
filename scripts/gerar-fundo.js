"use strict";

/*
 * Gera o padrão próprio do fundo da conversa (seção 8.2 da v4):
 *   node scripts/gerar-fundo.js
 * cria public/assets/fundo/padrao-claro.svg e padrao-escuro.svg.
 *
 * Ladrilho de 360 x 360 px que se repete sem emenda (os desenhos perto da
 * borda são repetidos do outro lado). 55 desenhos de linha, monocromáticos,
 * sem preenchimento, com traço de cerca de 1,35 px, de 20 a 26 px, girados de
 * forma variada e espalhados por amostragem de "melhor candidato" num toro,
 * o que evita linhas, colunas e regiões vazias. Os desenhos são próprios, no
 * tema casa e conversa; nenhum vem do WhatsApp.
 */
const { mkdirSync, writeFileSync } = require("node:fs");
const { resolve } = require("node:path");

const LADO = 360;
const QUANTIDADE = 55;
const TRACO = 1.35;

// Desenhos em uma caixa de 24 x 24.
const DESENHOS = [
  // chave inglesa
  '<path d="M14.5 3.5a4.5 4.5 0 0 0-4.2 6.1l-6.7 6.7a1.8 1.8 0 0 0 2.5 2.5l6.7-6.7a4.5 4.5 0 0 0 6.1-4.2l-2.8 2.8-2.4-.6-.6-2.4z"/>',
  // gota
  '<path d="M12 3.5c3 4 5.5 7.2 5.5 10.2a5.5 5.5 0 0 1-11 0C6.5 10.7 9 7.5 12 3.5z"/>',
  // lâmpada
  '<path d="M9 17.5h6M9.5 20.5h5M8.6 14.6a6 6 0 1 1 6.8 0c-.6.5-.9 1.2-.9 1.9v1h-5v-1c0-.7-.3-1.4-.9-1.9z"/>',
  // tomada
  '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9.5 9.5v3M14.5 9.5v3M10.5 15.5h3"/>',
  // torneira
  '<path d="M4 9.5h9a4 4 0 0 1 4 4v1.5M4 7v5M9 9.5v-3h3M17 18.5v.5M17 21v.5"/>',
  // martelo
  '<path d="M11 6.5l3.5-3 6 6-2.5 2.5-3-3M13.5 8.5l-9 9a1.5 1.5 0 0 0 2 2l9-9"/>',
  // parafuso
  '<path d="M8.5 4.5h7M12 4.5v15M9 8.5l6 2M9 11.5l6 2M9 14.5l6 2M10 19.5l2 2 2-2"/>',
  // fita métrica
  '<rect x="3.5" y="7" width="12" height="12" rx="3"/><circle cx="9.5" cy="13" r="2.5"/><path d="M15.5 16h5v3h-5M18 16v1.5"/>',
  // balão de conversa
  '<path d="M6 5h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-8l-4 3.5V17a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z"/>',
  // coração
  '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  // estrela
  '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
  // folha
  '<path d="M5 19C5 10 10 5 19.5 4.5 19 14 14 19 5 19zM5 19l8-8"/>',
  // xícara
  '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5V6M11 3.5V6"/>',
  // relógio
  '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  // casa
  '<path d="M4 11.5l8-7 8 7M6.5 9.5v10h11v-10M10 19.5v-5h4v5"/>',
  // chave de fenda
  '<path d="M14 4l6 6-2 2-6-6zM12 8l-7.5 7.5L4 20l4.5-.5L16 12"/>',
];

// Gerador pseudoaleatório com semente, para o ladrilho ser sempre o mesmo.
function sementeira(semente) {
  let estado = semente >>> 0;
  return () => {
    estado = (estado * 1664525 + 1013904223) >>> 0;
    return estado / 4294967296;
  };
}

function distanciaToro(a, b) {
  const dx = Math.min(Math.abs(a.x - b.x), LADO - Math.abs(a.x - b.x));
  const dy = Math.min(Math.abs(a.y - b.y), LADO - Math.abs(a.y - b.y));
  return Math.hypot(dx, dy);
}

// Amostragem de melhor candidato: cada ponto novo é o mais distante dos já escolhidos.
function pontos(aleatorio) {
  const lista = [];
  for (let i = 0; i < QUANTIDADE; i += 1) {
    let melhor = null;
    let distanciaMelhor = -1;
    for (let tentativa = 0; tentativa < 40; tentativa += 1) {
      const candidato = { x: aleatorio() * LADO, y: aleatorio() * LADO };
      const menor = lista.length ? Math.min(...lista.map((ponto) => distanciaToro(ponto, candidato))) : LADO;
      if (menor > distanciaMelhor) {
        distanciaMelhor = menor;
        melhor = candidato;
      }
    }
    lista.push(melhor);
  }
  return lista;
}

function ladrilho(cor) {
  const aleatorio = sementeira(20261129);
  const elementos = [];
  pontos(aleatorio).forEach((ponto, indice) => {
    const desenho = DESENHOS[indice % DESENHOS.length];
    const tamanho = 20 + aleatorio() * 6;
    const escala = tamanho / 24;
    const giro = Math.round(aleatorio() * 360);
    const traco = (TRACO / escala).toFixed(2);
    // Repete do outro lado os desenhos que cruzam a borda, para não haver emenda.
    const deslocamentos = [0];
    const margem = tamanho;
    const xs = [0];
    const ys = [0];
    if (ponto.x < margem) xs.push(LADO);
    if (ponto.x > LADO - margem) xs.push(-LADO);
    if (ponto.y < margem) ys.push(LADO);
    if (ponto.y > LADO - margem) ys.push(-LADO);
    for (const dx of xs) {
      for (const dy of ys) {
        const x = (ponto.x + dx).toFixed(1);
        const y = (ponto.y + dy).toFixed(1);
        elementos.push(`<g transform="translate(${x} ${y}) rotate(${giro}) scale(${escala.toFixed(3)}) translate(-12 -12)" stroke-width="${traco}">${desenho}</g>`);
      }
    }
    void deslocamentos;
  });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${LADO}" height="${LADO}" viewBox="0 0 ${LADO} ${LADO}">`,
    `<g fill="none" stroke="${cor}" stroke-linecap="round" stroke-linejoin="round">`,
    ...elementos,
    "</g>",
    "</svg>",
    "",
  ].join("\n");
}

const pasta = resolve(__dirname, "../public/assets/fundo");
mkdirSync(pasta, { recursive: true });
writeFileSync(resolve(pasta, "padrao-claro.svg"), ladrilho("#d9d2c5"));
writeFileSync(resolve(pasta, "padrao-escuro.svg"), ladrilho("#1b252c"));
console.log(`Ladrilhos gerados em ${pasta}: ${QUANTIDADE} desenhos de ${DESENHOS.length} tipos.`);
