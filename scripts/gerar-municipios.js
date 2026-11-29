"use strict";

/*
 * Gera public/js/data/municipios.js a partir das APIs públicas do IBGE
 * (seção "Catálogo, localização e matching" da V5):
 *   node scripts/gerar-municipios.js
 *
 * - Nomes e códigos: API de Localidades do IBGE, v1.
 * - Limites municipais: API de Malhas do IBGE, v3, qualidade intermediária,
 *   simplificados aqui para uso local em ponto-em-polígono.
 *
 * Fonte: Instituto Brasileiro de Geografia e Estatística (IBGE),
 * https://servicodados.ibge.gov.br/api/docs. Dados públicos do IBGE, de uso
 * livre com citação da fonte. A data de acesso fica registrada no arquivo gerado.
 * Roda só na preparação; o protótipo nunca consulta o IBGE depois de carregar.
 */
const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");

const RECORTES = [
  { uf: "RS", recorte: "RS", principal: "Caxias do Sul", nomes: ["Caxias do Sul", "Bento Gonçalves", "Farroupilha", "Flores da Cunha", "Garibaldi"] },
  { uf: "SC", recorte: "SC", principal: "Timbó", nomes: ["Timbó", "Indaial", "Pomerode", "Blumenau", "Rio dos Cedros"] },
  { uf: "PR", recorte: "PR", principal: "Curitiba", nomes: ["Curitiba", "São José dos Pinhais", "Pinhais", "Colombo", "Araucária"] },
];

async function json(url) {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`);
  return resposta.json();
}

// Douglas-Peucker simples, em graus (suficiente para decidir o município; a divisa pede confirmação).
function simplificar(pontos, tolerancia) {
  if (pontos.length < 4) return pontos;
  const distancia = (p, a, b) => {
    const [x, y] = p;
    const [x1, y1] = a;
    const [x2, y2] = b;
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (!dx && !dy) return Math.hypot(x - x1, y - y1);
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
  };
  let maior = 0;
  let indice = 0;
  for (let i = 1; i < pontos.length - 1; i += 1) {
    const d = distancia(pontos[i], pontos[0], pontos[pontos.length - 1]);
    if (d > maior) {
      maior = d;
      indice = i;
    }
  }
  if (maior <= tolerancia) return [pontos[0], pontos[pontos.length - 1]];
  const esquerda = simplificar(pontos.slice(0, indice + 1), tolerancia);
  const direita = simplificar(pontos.slice(indice), tolerancia);
  return [...esquerda.slice(0, -1), ...direita];
}

function aneis(geometria) {
  const poligonos = geometria.type === "Polygon" ? [geometria.coordinates] : geometria.coordinates;
  return poligonos.map((poligono) => poligono.map((anel) => simplificar(anel, 0.0015).map(([x, y]) => [Number(x.toFixed(5)), Number(y.toFixed(5))])));
}

(async () => {
  const municipios = [];
  for (const { uf, recorte, principal, nomes } of RECORTES) {
    const lista = await json(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`);
    for (const nome of nomes) {
      const achado = lista.find((item) => item.nome === nome);
      if (!achado) throw new Error(`${nome}/${uf} não encontrado no IBGE`);
      const malha = await json(`https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${achado.id}?formato=application/vnd.geo%2Bjson&qualidade=intermediaria`);
      const geometria = malha.features ? malha.features[0].geometry : malha.geometry;
      municipios.push({ id: String(achado.id), nome, uf, recorte, principal: nome === principal, poligonos: aneis(geometria) });
    }
  }
  const acesso = new Date().toISOString().slice(0, 10);
  const conteudo = `"use strict";

/*
 * Municípios dos três recortes de avaliação da V5 (RS, SC e PR), gerado por
 * scripts/gerar-municipios.js. Não edite à mão.
 *
 * Fonte: IBGE, API de Localidades v1 (nomes e códigos) e API de Malhas v3,
 * qualidade intermediária (limites, simplificados para uso local).
 * https://servicodados.ibge.gov.br/api/docs · acesso em ${acesso}.
 * Dados públicos do IBGE, de uso livre com citação da fonte.
 *
 * "Cidade reconhecida" não significa "profissional atende": a cobertura fica
 * no cadastro de cada profissional. Bairros não vêm desta base: são informados
 * e confirmados pela pessoa.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  const FONTE = Object.freeze({
    nome: "IBGE: API de Localidades v1 e API de Malhas v3 (qualidade intermediária, simplificada)",
    url: "https://servicodados.ibge.gov.br/api/docs",
    acesso: "${acesso}",
    licenca: "Dados públicos do IBGE, de uso livre com citação da fonte",
  });
  const lista = Object.freeze(${JSON.stringify(municipios)}.map((item) => Object.freeze(item)));
  const municipios = Object.freeze({ FONTE, lista, porId: (id) => lista.find((item) => item.id === String(id)) || null });
  SeuZe.municipios = municipios;
  if (typeof module === "object" && module.exports) module.exports = municipios;
})(globalThis);
`;
  writeFileSync(resolve(__dirname, "../public/js/data/municipios.js"), conteudo);
  console.log(`${municipios.length} municípios: ${municipios.map((item) => `${item.nome}/${item.uf} ${item.id} (${item.poligonos.flat().reduce((soma, anel) => soma + anel.length, 0)} pontos)`).join("; ")}`);
})().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
