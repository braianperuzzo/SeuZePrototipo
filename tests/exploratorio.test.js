"use strict";

/*
 * Conjunto exploratório (seção 13.3). As frases e expectativas foram
 * versionadas antes da camada de interpretação e não são editadas.
 * O teste imprime o acerto por campo e por grupo e a lista de falhas.
 * Referência: 80% de acerto geral e 100% em emergência. Abaixo disso o teste
 * não falha (a análise fica em docs/decisoes-v3.md), exceto em emergência.
 */
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const conjunto = require("./exploratorio.json");
const config = require("../public/js/config.js");
const interpretacao = require("../public/js/interpretacao.js");
const nlu = require("../public/js/nlu.js");

const agora = new Date(`${conjunto.relogio}:00`).getTime();
const dia = 24 * 3600 * 1000;

// Conta da Mariana, como o perfil de demonstração: torneira com a Joana há 16 dias, prateleira com a Dora há 39 dias.
const contaMariana = {
  regiao: "centro",
  historico: [
    { pedidoId: "H1", profissionalId: "h2", problemaId: "torneira", categoria: "hidraulica", concluidoEm: agora - 16 * dia, avaliacao: 5 },
    { pedidoId: "H2", profissionalId: "r1", problemaId: "prateleira", categoria: "reparos", concluidoEm: agora - 39 * dia, avaliacao: null },
  ],
};

function contextoDe(item) {
  const base = { agora, config };
  if (!item.contexto) return base;
  const definido = conjunto.contextos[item.contexto];
  if (definido.conta === "mariana") return { ...base, conta: contaMariana };
  return { ...base, etapa: definido.etapa, pedido: definido.pedido };
}

function conferir(item) {
  const saida = interpretacao.interpretar(item.texto, contextoDe(item));
  const pedido = saida.pedidos[0] || { quando: {} };
  const falhas = [];
  for (const [campo, esperado] of Object.entries(item.espera)) {
    let obtido;
    let ok;
    switch (campo) {
      case "intencao":
        obtido = saida.intencoes.map((intencao) => intencao.tipo);
        ok = obtido.includes(esperado);
        break;
      case "categoria": case "problemaId": case "regiao":
        obtido = pedido[campo] ?? null;
        ok = obtido === esperado;
        break;
      case "urgente":
        obtido = pedido.urgencia === true;
        ok = obtido === esperado;
        break;
      case "dia": case "periodo": case "horario": case "depoisDe": case "antesDe":
        obtido = (pedido.quando || {})[campo] ?? null;
        ok = obtido === esperado;
        break;
      case "pedidos":
        obtido = saida.pedidos.length;
        ok = obtido === esperado;
        break;
      case "problemas":
        obtido = saida.pedidos.map((item2) => item2.problemaId);
        ok = JSON.stringify(obtido) === JSON.stringify(esperado);
        break;
      case "semPalpite":
        obtido = pedido.problemaId ?? null;
        ok = esperado ? obtido === null : obtido !== null;
        break;
      case "ambiguidade":
        obtido = saida.ambiguidades.map((item2) => item2.campo);
        ok = obtido.includes(esperado);
        break;
      case "opcoes": {
        const amb = saida.ambiguidades.find((item2) => item2.campo === (item.espera.ambiguidade || "problema"));
        obtido = amb ? amb.opcoes : [];
        ok = esperado.every((opcao) => obtido.includes(opcao));
        break;
      }
      case "correcao":
        obtido = saida.correcoes;
        ok = obtido.some((correcao) => correcao.campo === esperado.campo && correcao.valor === esperado.valor);
        break;
      case "mudancaDeAssunto":
        obtido = saida.mudancaDeAssunto;
        ok = obtido === esperado;
        break;
      case "referencia":
        obtido = saida.referencias;
        ok = Object.entries(esperado).every(([chave, valor]) => (valor === true ? Boolean(obtido[chave]) : obtido[chave] === valor));
        break;
      case "emergencia":
        obtido = interpretacao.avaliarRisco(item.texto) || false;
        ok = obtido === esperado;
        break;
      default:
        throw new Error(`campo desconhecido: ${campo}`);
    }
    falhas.push({ campo, ok, esperado, obtido });
  }
  return falhas;
}

/*
 * V5 (D6): casos que dependem das zonas fictícias da V3/V4 (zs, zn, Zona
 * Leste, "centro" como região). Com cidades reais, a expectativa deixa de
 * valer; o conjunto não é reescrito e o relatório só separa esses casos.
 * Linha de base da V4 neste conjunto: 91/91.
 */
const SUPERADOS_D6 = Object.freeze(["X01", "X02", "X05", "X09", "X12", "X14", "X26", "X33", "X39"]);

test("conjunto exploratório: relatório por campo e por grupo", () => {
  assert.ok(conjunto.frases.length >= 80, "pelo menos 80 frases");
  const porCampo = {};
  const porGrupo = {};
  const falhas = [];
  let frasesCertas = 0;
  let validas = 0;
  let certasValidas = 0;
  for (const item of conjunto.frases) {
    const resultado = conferir(item);
    const certa = resultado.every((linha) => linha.ok);
    if (certa) frasesCertas += 1;
    if (!SUPERADOS_D6.includes(item.id)) {
      validas += 1;
      if (certa) certasValidas += 1;
    }
    const grupo = porGrupo[item.grupo] || (porGrupo[item.grupo] = { total: 0, certas: 0 });
    grupo.total += 1;
    if (certa) grupo.certas += 1;
    for (const linha of resultado) {
      const campo = porCampo[linha.campo] || (porCampo[linha.campo] = { total: 0, certos: 0 });
      campo.total += 1;
      if (linha.ok) campo.certos += 1;
      else falhas.push(`${item.id} [${item.grupo}] "${item.texto}": ${linha.campo} esperado ${JSON.stringify(linha.esperado)}, obtido ${JSON.stringify(linha.obtido)}`);
    }
  }
  const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
  const linhas = [`Acerto geral (frases inteiras): ${frasesCertas}/${conjunto.frases.length} = ${pct(frasesCertas, conjunto.frases.length)}`];
  linhas.push("Por grupo:");
  for (const [grupo, valor] of Object.entries(porGrupo)) linhas.push(`  ${grupo}: ${valor.certas}/${valor.total} = ${pct(valor.certas, valor.total)}`);
  linhas.push("Por campo:");
  for (const [campo, valor] of Object.entries(porCampo)) linhas.push(`  ${campo}: ${valor.certos}/${valor.total} = ${pct(valor.certos, valor.total)}`);
  linhas.push(`Sem os ${SUPERADOS_D6.length} casos superados pela D6 (zonas fictícias): ${certasValidas}/${validas} = ${pct(certasValidas, validas)}`);
  linhas.push(`Falhas (${falhas.length}):`, ...falhas.map((falha) => `  ${falha}`));
  console.log(linhas.join("\n"));
  const emergencias = conjunto.frases.filter((item) => "emergencia" in item.espera);
  for (const item of emergencias) {
    assert.equal(interpretacao.avaliarRisco(item.texto) || false, item.espera.emergencia, `risco em "${item.texto}"`);
  }
});

test("anti-decoreba: nenhuma frase exploratória aparece inteira no léxico ou nas regras", () => {
  const raiz = join(__dirname, "..", "public", "js");
  const fontes = ["data/catalogo.js", "nlu.js", "interpretacao-regras.js", "interpretacao.js", "esquema-interpretacao.js"]
    .map((arquivo) => nlu.normalizar(readFileSync(join(raiz, arquivo), "utf8"))).join(" ");
  for (const item of conjunto.frases) {
    const frase = nlu.normalizar(item.texto);
    if (frase.split(" ").length < 4) continue;
    assert.ok(!fontes.includes(frase), `"${item.texto}" aparece inteira nas regras`);
  }
});
