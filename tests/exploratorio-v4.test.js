"use strict";

/*
 * Conjunto exploratório da v4 (seção 14.3). As frases e expectativas foram
 * versionadas antes de qualquer mudança nas regras de interpretação da v4 e
 * não são editadas. Parte das frases é conferida na camada de interpretação
 * ("espera") e parte na conversa inteira ("conversa"), porque perguntas,
 * respostas ao Seu Zé e mensagens do profissional dependem do contexto.
 *
 * Referência: 85% de acerto geral. O teste não falha abaixo disso; cada falha
 * é analisada em docs/decisoes-v4.md.
 */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const conjunto = require("./exploratorio-v4.json");
const config = require("../public/js/config.js");
const clock = require("../public/js/clock.js");
const dialog = require("../public/js/dialog.js");
const contasDemo = require("../public/js/data/contas-demo.js");
const interpretacao = require("../public/js/interpretacao.js");

const agora = clock.interpretarRelogio(conjunto.relogio);

// Perfil de demonstração pelo papel, sem depender do nome escolhido para ele.
function perfilDe(chave) {
  if (chave === "cliente_novo") {
    return contasDemo.ordem.find((id) => contasDemo.perfis[id].tipo === "cliente" && !contasDemo.perfis[id].conta) || null;
  }
  if (chave.startsWith("profissional:")) {
    const alvo = chave.slice("profissional:".length);
    if (typeof contasDemo.perfilDoProfissional === "function") return contasDemo.perfilDoProfissional(alvo);
    return contasDemo.ordem.find((id) => contasDemo.profissionalIdDe(id) === alvo) || null;
  }
  return contasDemo.perfis[chave] ? chave : null;
}

function contextoDe(item) {
  const base = { agora, config };
  if (!item.contexto) return base;
  const definido = conjunto.contextos[item.contexto];
  return { ...base, etapa: definido.etapa, pedido: definido.pedido };
}

function parcial(obtido, esperado) {
  return Boolean(obtido) && Object.entries(esperado).every(([chave, valor]) => obtido[chave] === valor);
}

function conferirInterpretacao(item) {
  const saida = interpretacao.interpretar(item.texto, contextoDe(item));
  const pedido = saida.pedidos[0] || { quando: {} };
  const quando = pedido.quando || {};
  const linhas = [];
  for (const [campo, esperado] of Object.entries(item.espera)) {
    let obtido;
    let ok;
    switch (campo) {
      case "categoria": case "problemaId": case "regiao":
        obtido = pedido[campo] ?? null;
        ok = obtido === esperado;
        break;
      case "urgente":
        obtido = pedido.urgencia === true;
        ok = obtido === esperado;
        break;
      case "dia": case "periodo": case "horario": case "depoisDe": case "antesDe":
        obtido = quando[campo] ?? null;
        ok = obtido === esperado;
        break;
      case "alternativas":
        obtido = quando.alternativas || [];
        ok = obtido.length === esperado.length && esperado.every((alternativa, indice) => parcial(obtido[indice], alternativa));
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
      case "mudancaDeAssunto":
        obtido = saida.mudancaDeAssunto;
        ok = obtido === esperado;
        break;
      case "foraDaArea":
        obtido = saida.foraDaArea ? saida.foraDaArea.tipo : null;
        ok = obtido === esperado;
        break;
      case "emergencia":
        obtido = interpretacao.avaliarRisco(item.texto) || false;
        ok = obtido === esperado;
        break;
      default:
        throw new Error(`campo desconhecido: ${campo}`);
    }
    linhas.push({ campo, ok, esperado, obtido });
  }
  return linhas;
}

class Roteiro {
  constructor() {
    this.agora = agora;
    this.sessao = dialog.criarSessao();
    this.executar({ tipo: "sistema", acao: "iniciar" });
  }

  executar(entrada) {
    const resultado = dialog.responder(this.sessao, entrada, { agora: this.agora, config, aleatorio: () => 0.4721 });
    this.sessao = resultado.sessao;
    this.agora += clock.MINUTO;
    return resultado.saidas;
  }

  perfil(chave) {
    const id = perfilDe(chave);
    if (!id) throw new Error(`perfil inexistente: ${chave}`);
    this.executar({ tipo: "sistema", acao: "perfil", perfil: id });
  }

  texto(valor) {
    return this.executar({ tipo: "texto", texto: valor, conversa: this.sessao.aparelho.perspectiva });
  }

  botao(padrao) {
    const conversa = this.sessao.aparelho.perspectiva;
    const regex = new RegExp(padrao, "i");
    const mensagem = [...this.sessao.mensagens].reverse()
      .find((item) => item.conversa === conversa && !item.usada && item.acoes.some((acao) => regex.test(acao.titulo)));
    if (!mensagem) throw new Error(`nenhum botão com /${padrao}/`);
    const acao = mensagem.acoes.find((item) => regex.test(item.titulo));
    return this.executar({ tipo: "acao", mensagemId: mensagem.id, acaoId: acao.id });
  }

  ultimaDoZe() {
    const conversa = this.sessao.aparelho.perspectiva;
    const lista = this.sessao.mensagens.filter((item) => item.conversa === conversa && item.autor === "ze");
    return lista.length ? lista[lista.length - 1].texto : "";
  }
}

function textoDe(mensagens) {
  return mensagens.filter((item) => item.autor === "ze")
    .map((item) => [item.texto, ...(item.acoes || []).map((acao) => `${acao.titulo} ${acao.descricao || ""}`)].join("\n"))
    .join("\n");
}

function conferirConversa(item) {
  const roteiro = new Roteiro();
  const plano = item.conversa;
  roteiro.perfil(plano.perfil);
  for (const passo of plano.antes || []) {
    if (typeof passo === "string") roteiro.texto(passo);
    else if (passo.botao) roteiro.botao(passo.botao);
    else if (passo.perfil) roteiro.perfil(passo.perfil);
  }
  const anterior = roteiro.ultimaDoZe();
  const saidas = roteiro.texto(item.texto);
  const resposta = textoDe(saidas);
  const linhas = [];
  if (plano.resposta) linhas.push({ campo: "resposta", ok: new RegExp(plano.resposta, "i").test(resposta), esperado: plano.resposta, obtido: resposta });
  if (plano.sem) linhas.push({ campo: "sem", ok: !new RegExp(plano.sem, "i").test(resposta), esperado: `sem ${plano.sem}`, obtido: resposta });
  if (plano.naoRepetir) {
    const primeira = (saidas.find((mensagem) => mensagem.autor === "ze") || {}).texto || "";
    linhas.push({ campo: "naoRepetir", ok: primeira !== anterior, esperado: "resposta diferente da anterior", obtido: primeira });
  }
  linhas.push({ campo: "respondeu", ok: saidas.some((mensagem) => mensagem.autor === "ze"), esperado: "alguma mensagem do Seu Zé", obtido: saidas.length });
  return linhas;
}

function conferir(item) {
  try {
    return item.conversa ? conferirConversa(item) : conferirInterpretacao(item);
  } catch (erro) {
    return [{ campo: "excecao", ok: false, esperado: "sem exceção", obtido: String(erro && erro.message) }];
  }
}

/*
 * V5 (D6): estes casos testam as quatro zonas fictícias da V4 (Centro, Zona
 * Norte, Zona Sul, Zona Leste), os bairros inventados delas ou a regra da V4
 * de que cidade real é fora da área. A V5 troca isso por cidades reais, então
 * as expectativas deles deixam de valer. O conjunto da V4 fica congelado como
 * estava (sem reescrever expectativas); o relatório só separa esses casos.
 * O comportamento equivalente na V5 é medido pelo conjunto independente
 * (tests/auditoria-v5.json) e pelos testes de interpretação com cidades.
 * Linha de base da V4 neste conjunto: 74/76 (falhas V27 e V28).
 */
const SUPERADOS_D6 = Object.freeze(["V05", "V33", "V34", "V35", "V36", "V37", "V38", "V39", "V40", "V41", "V43", "V45", "V52", "V59", "V63", "V69", "V71", "V73"]);

test("conjunto exploratório da v4: relatório por grupo", () => {
  assert.ok(conjunto.frases.length >= 60, "pelo menos 60 frases");
  const porGrupo = {};
  const falhas = [];
  const superados = [];
  let certas = 0;
  let validos = 0;
  let certasValidas = 0;
  for (const item of conjunto.frases) {
    const linhas = conferir(item);
    const certa = linhas.every((linha) => linha.ok);
    if (SUPERADOS_D6.includes(item.id)) {
      superados.push(`${item.id} ${certa ? "ainda passa" : "superado"}`);
    } else {
      validos += 1;
      if (certa) certasValidas += 1;
    }
    if (certa) certas += 1;
    const grupo = porGrupo[item.grupo] || (porGrupo[item.grupo] = { total: 0, certas: 0 });
    grupo.total += 1;
    if (certa) grupo.certas += 1;
    for (const linha of linhas.filter((item2) => !item2.ok)) {
      const obtido = typeof linha.obtido === "string" ? linha.obtido.replace(/\s+/g, " ").slice(0, 160) : JSON.stringify(linha.obtido);
      falhas.push(`${item.id} [${item.grupo}] "${item.texto}": ${linha.campo} esperado ${JSON.stringify(linha.esperado)}, obtido ${obtido}`);
    }
  }
  const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
  const linhas = [`Acerto geral (frases inteiras): ${certas}/${conjunto.frases.length} = ${pct(certas, conjunto.frases.length)} (referência 85%)`, "Por grupo:"];
  for (const [grupo, valor] of Object.entries(porGrupo)) linhas.push(`  ${grupo}: ${valor.certas}/${valor.total} = ${pct(valor.certas, valor.total)}`);
  linhas.push(`Sem os ${SUPERADOS_D6.length} casos superados pela D6 (zonas fictícias): ${certasValidas}/${validos} = ${pct(certasValidas, validos)}`);
  linhas.push(`Casos superados pela D6: ${superados.join(", ")}`);
  linhas.push(`Falhas (${falhas.length}):`, ...falhas.map((falha) => `  ${falha}`));
  console.log(linhas.join("\n"));
});
