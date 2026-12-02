"use strict";

/*
 * Testes estáticos (v2 e seção 13.7 da v3): segurança, privacidade, CSP,
 * relógio centralizado, armazenamento só em armazenamento.js, textos sem
 * travessão longo, sem menção a IA e controles com ação.
 */
const assert = require("node:assert/strict");
const { readFileSync, readdirSync, statSync } = require("node:fs");
const { join, relative, resolve } = require("node:path");
const test = require("node:test");

const raiz = resolve(__dirname, "..");
const publico = join(raiz, "public");

function arquivos(pasta, filtro) {
  const lista = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) lista.push(...arquivos(caminho, filtro));
    else if (filtro(caminho)) lista.push(caminho);
  }
  return lista;
}

const scripts = arquivos(join(publico, "js"), (caminho) => caminho.endsWith(".js"));
const ler = (caminho) => readFileSync(caminho, "utf8");
const nome = (caminho) => relative(raiz, caminho).replace(/\\/g, "/");
const html = ler(join(publico, "index.html"));

// Remove comentários e strings para analisar só o código.
function semComentarios(codigo) {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

test("sem módulos ES: nem import/export nem type=module", () => {
  for (const arquivo of scripts) {
    const codigo = semComentarios(ler(arquivo));
    assert.doesNotMatch(codigo, /^\s*(import|export)\s/m, nome(arquivo));
  }
  assert.doesNotMatch(html, /type=["']module["']/);
  const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.ok(tags.length > 5);
  for (const [, atributos, corpo] of tags) {
    assert.match(atributos, /\sdefer\b/, "scripts clássicos com defer");
    assert.match(atributos, /\ssrc=/, "sem script inline");
    assert.equal(corpo.trim(), "");
  }
});

/*
 * V5 (D5): a persistência passou a ser IndexedDB transacional, com o id da aba
 * em sessionStorage e aviso entre abas por BroadcastChannel; localStorage só
 * para ler e apagar a chave da V4 na migração. Tudo continua confinado a
 * armazenamento.js. A expectativa de rede não muda: nenhuma API de rede.
 */
test("nenhuma API de rede; armazenamento do navegador só em armazenamento.js", () => {
  const proibidos = [/\bfetch\s*\(/, /XMLHttpRequest/, /\bWebSocket\b/, /sendBeacon/, /document\.cookie/, /\bEventSource\b/];
  const confinados = [/localStorage/, /sessionStorage/, /indexedDB/i, /BroadcastChannel/];
  const usos = new Set();
  for (const arquivo of scripts) {
    const codigo = semComentarios(ler(arquivo));
    for (const padrao of proibidos) assert.doesNotMatch(codigo, padrao, `${nome(arquivo)}: ${padrao}`);
    for (const padrao of confinados) {
      if (!padrao.test(codigo)) continue;
      assert.equal(nome(arquivo), "public/js/armazenamento.js", `${padrao} fora do módulo: ${nome(arquivo)}`);
      usos.add(String(padrao));
    }
  }
  assert.equal(usos.size, confinados.length, "armazenamento.js usa IndexedDB, sessionStorage, BroadcastChannel e lê a chave da V4");
});

test("interface sem menção a inteligência artificial e valores sem 'a partir de'", () => {
  const alvos = [...arquivos(publico, (caminho) => /\.(js|html)$/.test(caminho))];
  for (const arquivo of alvos) {
    const strings = [...semComentarios(ler(arquivo)).matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((item) => item[2]).join("\n");
    const texto = arquivo.endsWith(".html") ? ler(arquivo) : strings;
    assert.doesNotMatch(texto, /intelig[eê]ncia artificial|\bIA\b|\bAI\b/, nome(arquivo));
    assert.doesNotMatch(texto, /a partir de R\$|a partir de \$\{/i, nome(arquivo));
  }
  const css = ler(join(publico, "css", "styles.css"));
  assert.doesNotMatch(css + html, /demo-flutuante/, "botão Demo flutuante da v2 removido (B12)");
  // v4 (6.2 e 6.3): a faixa "Demonstração · dados fictícios" e a barra de três linhas saíram; fica a faixa de identificação.
  assert.match(html, /class="barra-demo"/);
  assert.doesNotMatch(html, /faixa-demo|demo-barra|Demonstração · dados fictícios/);
});

test("avisos institucionais concentrados na abertura e no perfil", () => {
  const arquivos = ["js/app.js", "js/ui/telas.js", "js/data/flows.js"];
  const textos = arquivos.map((arquivo) => {
    let codigo = semComentarios(ler(join(publico, arquivo)));
    if (arquivo === "js/ui/telas.js") {
      const aviso = /detalhes\.appendChild\(el\("p", null, "([^"]+)"\)\);/;
      const trecho = codigo.match(aviso)?.[1] || "";
      assert.doesNotMatch(trecho, /acad[eê]mic/i);
      assert.match(trecho, /Não há contratações nem cobranças reais/);
      assert.match(trecho, /cadastro e os registros dos pedidos ficam neste navegador/);
      assert.match(codigo, /Minha conta e escolha Excluir meus dados/);
      codigo = codigo.replace(aviso, "");
    }
    return [...codigo.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((item) => item[2]).join("\n");
  }).join("\n");
  const aviso = '<button type="button" class="inicio-conversa" data-acao="privacidade" aria-haspopup="dialog" title="Informações e privacidade">Demonstração. Sem contratações ou cobranças reais.</button>';
  assert.ok(html.includes(aviso));
  assert.doesNotMatch(`${html.replace(aviso, "")}\n${textos}`, /prot[oó]tipo|acad[eê]mic|dados fict[ií]cios|ambiente de avaliação|privacidade do teste|termos do teste/i);
});

// v4 (7.2): avisos de simulação só onde a seção 7.1 manda; nunca dentro das mensagens.
test("mensagens sem '(simulado)', '(ilustrativa)' ou '(fictício)'", () => {
  for (const arquivo of ["dialog.js", "retomada.js", "flows.js", join("data", "flows.js"), join("data", "contas-demo.js")]) {
    const strings = [...semComentarios(ler(join(publico, "js", arquivo))).matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((item) => item[2]).join("\n");
    assert.doesNotMatch(strings, /\((simulad[oa]s?|ilustrativ[oa]|fict[ií]ci[oa])\)/i, arquivo);
    assert.doesNotMatch(strings, /Valores simulados\./, arquivo);
  }
});

test("data e hora só pelo relógio: nada de new Date() vazio ou Date.now() fora de clock.js", () => {
  for (const arquivo of scripts) {
    if (arquivo.endsWith(`${join("js", "clock.js")}`)) continue;
    const codigo = semComentarios(ler(arquivo));
    assert.doesNotMatch(codigo, /new\s+Date\s*\(\s*\)/, nome(arquivo));
    assert.doesNotMatch(codigo, /Date\.now\s*\(/, nome(arquivo));
  }
  assert.doesNotMatch(semComentarios(ler(join(publico, "js", "app.js"))), /function clock\(/, "clock(index) da v1 removida");
});

test("innerHTML só recebe constantes (ícones SVG)", () => {
  for (const arquivo of scripts) {
    const codigo = semComentarios(ler(arquivo));
    for (const [, valor] of codigo.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)) {
      const constante = /^ICONES\[[^\]]+\]$/.test(valor.trim()) || /^(["'])[^"'`$]*\1$/.test(valor.trim());
      assert.ok(constante, `${nome(arquivo)}: innerHTML = ${valor.trim()}`);
    }
    assert.doesNotMatch(codigo, /insertAdjacentHTML|outerHTML\s*=|document\.write/, nome(arquivo));
  }
});

test("CSP por meta tag e sem handlers inline", () => {
  // V5 (D6): media-src blob: só para ouvir o áudio gravado no próprio aparelho; rede continua fechada.
  const hashCaptura = require("node:crypto").createHash("sha256").update("body {}").digest("base64");
  assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'sha256-${hashCaptura}'; img-src 'self' blob: data:; media-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">`));
  assert.doesNotMatch(html, /\son[a-z]+=/i, "sem atributos on*");
  assert.doesNotMatch(html, /\sstyle=/i, "sem estilo inline");
  assert.doesNotMatch(html, /https?:\/\//, "sem recursos externos no HTML");
  const css = ler(join(publico, "css", "styles.css"));
  assert.doesNotMatch(css, /url\(\s*["']?https?:/, "sem recursos externos no CSS");
  assert.doesNotMatch(css, /@import/);
});

test("todo controle do HTML tem ação tratada", () => {
  const app = ler(join(publico, "js", "app.js"));
  const botoes = [...html.matchAll(/<button\b([^>]*)>/g)].map(([, atributos]) => atributos);
  assert.ok(botoes.length >= 10);
  for (const atributos of botoes) {
    const acao = /data-acao="([^"]+)"/.exec(atributos);
    assert.ok(acao, `botão sem data-acao: ${atributos}`);
    const chave = acao[1];
    assert.ok(new RegExp(`(^|[\\s{,])"?${chave.replace(/-/g, "\\-")}"?\\s*:`, "m").test(app), `ação sem tratamento: ${chave}`);
  }
  const demo = ler(join(publico, "js", "ui", "demo.js"));
  for (const [, chave] of demo.matchAll(/botao\("[^"]+", "([^"]+)"/g)) {
    assert.ok(new RegExp(`\\b${chave}\\s*[:(,]`).test(app.slice(app.indexOf("ui.demo.iniciar"))), `controle de demonstração sem ação: ${chave}`);
  }
});

test("textos de interface e documentação sem travessão longo", () => {
  const alvos = [
    ...arquivos(publico, (caminho) => /\.(js|html|css|svg)$/.test(caminho)),
    join(raiz, "README.md"),
    ...arquivos(join(raiz, "docs"), (caminho) => caminho.endsWith(".md")),
    join(raiz, "tests", "corpus.json"),
  ];
  for (const arquivo of alvos) assert.doesNotMatch(ler(arquivo), /—/, nome(arquivo));
});

const segredoLiteral = /(?:(?<![\w-])["']?\b(?:api[_-]?key|client[_-]?secret|password|senha|(?:access[_-]?)?token)["']?\s*[:=]\s*["'\x60][^"'\x60\r\n]+["'\x60]|bearer\s+[a-z0-9]|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})/i;

test("detector distingue segredos literais de nomes e referências", () => {
  for (const exemplo of ['senha: "valor"', '"api_key": "valor"', "token = 'valor'", "Bearer abc", "-----BEGIN PRIVATE KEY-----"]) assert.match(exemplo, segredoLiteral);
  for (const exemplo of ['const alterarSenha = ["conta"]', 'senha: resposta.senha', 'password === "teste"']) assert.doesNotMatch(exemplo, segredoLiteral);
});

test("nenhum material privado, credencial ou dado pessoal no repositório publicado", () => {
  const alvos = [...arquivos(publico, (caminho) => /\.(js|html|css|svg|txt)$/.test(caminho)), join(raiz, "README.md"), ...arquivos(join(raiz, "docs"), (caminho) => caminho.endsWith(".md"))];
  for (const arquivo of alvos) {
    const texto = ler(arquivo);
    assert.equal(segredoLiteral.test(texto), false, nome(arquivo));
    assert.doesNotMatch(texto, /[\w.+-]+@(gmail|hotmail|outlook|yahoo|fiap)\.[a-z.]+/i, `${nome(arquivo)}: e-mail`);
  }
  const extensoes = arquivos(publico, () => true).map((caminho) => caminho.split(".").pop());
  assert.ok(extensoes.every((extensao) => ["html", "css", "js", "svg", "png", "jpg", "webp", "woff2", "txt"].includes(extensao)), `tipos publicados: ${[...new Set(extensoes)]}`);
});

test("ordem dos scripts respeita as dependências", () => {
  const ordem = [...html.matchAll(/<script defer src="js\/([^"]+)"/g)].map(([, arquivo]) => arquivo);
  const antes = (a, b) => assert.ok(ordem.indexOf(a) < ordem.indexOf(b), `${a} antes de ${b}`);
  antes("config.js", "clock.js");
  antes("clock.js", "agenda.js");
  antes("data/catalogo.js", "nlu.js");
  antes("model.js", "dialog.js");
  antes("nlu.js", "interpretacao-regras.js");
  antes("interpretacao-regras.js", "interpretacao.js");
  antes("esquema-interpretacao.js", "interpretacao.js");
  antes("interpretacao.js", "dialog.js");
  antes("data/contas-demo.js", "contas.js");
  antes("data/flows.js", "flows.js");
  antes("contas.js", "dialog.js");
  antes("pedidos.js", "retomada.js");
  antes("retomada.js", "dialog.js");
  antes("flows.js", "dialog.js");
  antes("armazenamento.js", "app.js");
  antes("negocio/acesso.js", "contas.js");
  antes("negocio/acesso.js", "flows.js");
  antes("data/municipios.js", "negocio/localizacao.js");
  antes("segredos.js", "app.js");
  antes("ui/flow.js", "app.js");
  antes("dialog.js", "cenarios.js");
  antes("store.js", "app.js");
  antes("ui/icones.js", "ui/mensagens.js");
  antes("ui/mensagens.js", "ui/folhas.js");
  antes("versao.js", "app.js");
  assert.equal(ordem[ordem.length - 1], "app.js");
  for (const arquivo of ordem) assert.ok(scripts.some((caminho) => nome(caminho) === `public/js/${arquivo}`), `arquivo existe: ${arquivo}`);
});
