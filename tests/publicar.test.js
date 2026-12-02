"use strict";

/*
 * Script de publicação (seções 11.2 e 13.7), num repositório Git temporário
 * com uma origin local. Nada é publicado de verdade.
 */
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { after, before, test } = require("node:test");

const raiz = resolve(__dirname, "..");
// No Windows, o bash do Git (o "bash" do sistema pode ser o WSL).
const BASH = [process.env.SEUZE_BASH, "C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files\\Git\\usr\\bin\\bash.exe", "/bin/bash", "/usr/bin/bash"]
  .find((caminho) => caminho && existsSync(caminho)) || "bash";

let base;
let repo;
let origem;
let casa;

function rodar(programa, args, opcoes = {}) {
  const resultado = spawnSync(programa, args, { encoding: "utf8", ...opcoes });
  if (resultado.error) throw resultado.error;
  return resultado;
}

function git(pasta, ...args) {
  const resultado = rodar("git", args, { cwd: pasta, env: { ...process.env, GIT_AUTHOR_NAME: "Teste", GIT_AUTHOR_EMAIL: "teste@exemplo.invalid", GIT_COMMITTER_NAME: "Teste", GIT_COMMITTER_EMAIL: "teste@exemplo.invalid" } });
  assert.equal(resultado.status, 0, `git ${args.join(" ")}: ${resultado.stderr}`);
  return resultado.stdout.trim();
}

function caminhoBash(caminho) {
  if (process.platform !== "win32") return caminho;
  return caminho.replace(/^([A-Za-z]):\\/, (_, letra) => `/${letra.toLowerCase()}/`).replace(/\\/g, "/");
}

function publicar(destino, commitPublico) {
  const env = { ...process.env, HOME: caminhoBash(casa) };
  if (destino !== undefined) env.SEUZE_DESTINO = destino;
  else delete env.SEUZE_DESTINO;
  if (commitPublico) env.SEUZE_COMMIT_PUBLICO = commitPublico;
  else delete env.SEUZE_COMMIT_PUBLICO;
  return rodar(BASH, [caminhoBash(join(repo, "scripts", "publicar.sh"))], { cwd: repo, env });
}

before(() => {
  base = mkdtempSync(join(tmpdir(), "seuze-publicar-"));
  casa = join(base, "casa");
  mkdirSync(casa);
  origem = join(base, "origem.git");
  git(base, "init", "--bare", "-b", "main", origem);
  repo = join(casa, "SeuZePrototipo");
  git(base, "clone", "-q", origem, repo);
  git(repo, "checkout", "-q", "-b", "main");
  git(repo, "config", "core.autocrlf", "false");
  for (const arquivo of ["scripts/publicar.sh", "public/js/versao.js", "public/index.html", ".gitattributes"]) {
    mkdirSync(join(repo, arquivo, ".."), { recursive: true });
    copyFileSync(join(raiz, arquivo), join(repo, arquivo));
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "inicial");
  git(repo, "push", "-q", "origin", "main");
});

after(() => {
  if (base) rmSync(base, { recursive: true, force: true });
});

test("o versao.js do repositório usa o marcador de export-subst", () => {
  assert.match(readFileSync(join(raiz, "public/js/versao.js"), "utf8"), /globalThis\.SEUZE_VERSAO = "\$Format:%h\$";/);
  assert.match(readFileSync(join(raiz, ".gitattributes"), "utf8"), /^public\/js\/versao\.js export-subst$/m);
});

test("V6-12: todos os bytes homologáveis e a substituição Git correspondem ao manifesto", async () => {
  const reference = require("../SeuZeValidacaoV2/reference-build-v6.json");
  const { prepareLocalBuild } = require("../SeuZeValidacaoV2/lib/local-build.cjs");
  const { createHash } = require("node:crypto");
  const local = await prepareLocalBuild(join(raiz, "public"));
  assert.equal(local.candidateId, reference.candidateId);
  assert.deepEqual(local.files, reference.files.map(({ path, sha256 }) => ({ path, sha256 })));
  for (const file of reference.files) {
    assert.equal(readFileSync(join(raiz, "public", file.path)).length, file.size, file.path);
  }
  const version = reference.files.find(file => file.path === "js/versao.js");
  const short = git(raiz, "-c", "core.abbrev=7", "log", "-1", "--format=%h", reference.sourceCommit);
  const exported = Buffer.from(readFileSync(join(raiz, "public", version.path), "utf8").replace("$Format:%h$", short));
  assert.deepEqual(version.variants, [
    { form: "checkout-marker", size: version.size, sha256: version.sha256 },
    { form: "git-archive-substitution", size: exported.length, sha256: createHash("sha256").update(exported).digest("hex") },
  ]);
});

test("recusa destino inválido, sem apagar nada", () => {
  const relativo = publicar("seuze-publicado");
  assert.notEqual(relativo.status, 0);
  assert.match(relativo.stderr, /caminho absoluto/);
  for (const destino of ["/", caminhoBash(casa), caminhoBash(repo), caminhoBash(join(repo, "public")), caminhoBash(base)]) {
    const resultado = publicar(destino);
    assert.notEqual(resultado.status, 0, destino);
    assert.match(resultado.stderr, /Destino inválido/, destino);
  }
  assert.notEqual(publicar(`${caminhoBash(casa)}/../casa/publicado`).status, 0, "caminho com ..");
  assert.ok(existsSync(join(repo, "public", "index.html")), "repositório intacto");
});

test("recusa pasta existente sem a marca do script e não mexe nela", () => {
  const alheia = join(casa, "alheia");
  mkdirSync(alheia);
  writeFileSync(join(alheia, "importante.txt"), "não apague");
  const resultado = publicar(caminhoBash(alheia));
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.stderr, /não foi criada por este script/);
  assert.equal(readFileSync(join(alheia, "importante.txt"), "utf8"), "não apague");
  const marcaFalsa = join(casa, "falsa");
  mkdirSync(marcaFalsa);
  writeFileSync(join(marcaFalsa, ".publicado-pelo-script"), "outra coisa\n");
  assert.notEqual(publicar(caminhoBash(marcaFalsa)).status, 0, "marca com conteúdo errado não vale");
});

test("recusa fora da main", () => {
  git(repo, "checkout", "-q", "-b", "outra");
  const resultado = publicar();
  git(repo, "checkout", "-q", "main");
  git(repo, "branch", "-q", "-D", "outra");
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.stderr, /não está na main/);
});

test("recusa com alteração local em arquivo rastreado e não mexe nela", () => {
  const arquivo = join(repo, "public", "index.html");
  const original = readFileSync(arquivo, "utf8");
  writeFileSync(arquivo, `${original}<!-- alteração local -->\n`);
  const resultado = publicar();
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.stderr, /alterações locais/);
  assert.match(readFileSync(arquivo, "utf8"), /alteração local/, "a alteração continua lá");
  writeFileSync(arquivo, original);
});

test("recusa commit local que não está na origin/main", () => {
  writeFileSync(join(repo, "public", "local.txt"), "não aprovado");
  git(repo, "add", "public/local.txt");
  git(repo, "commit", "-q", "-m", "local não aprovado");
  const resultado = publicar();
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.stderr, /commits que não estão na origin\/main/);
  git(repo, "reset", "-q", "--hard", "origin/main");
});

test("publica a origin/main com a versão real; a segunda publicação guarda a anterior; o repositório fica limpo", () => {
  const destino = join(casa, "seuze-publicado");
  const primeira = publicar();
  assert.equal(primeira.status, 0, primeira.stderr);
  const versao1 = git(repo, "log", "-1", "--format=%h", "origin/main");
  assert.match(readFileSync(join(destino, "js", "versao.js"), "utf8"), new RegExp(`SEUZE_VERSAO = "${versao1}"`));
  assert.ok(existsSync(join(destino, "index.html")));
  const manifesto = readFileSync(join(destino, "SHA256SUMS"), "utf8");
  assert.match(manifesto, /^[a-f0-9]{64} [ *]\.\/index\.html$/m);
  assert.match(manifesto, /^[a-f0-9]{64} [ *]\.\/js\/versao\.js$/m);
  assert.doesNotMatch(manifesto, /SHA256SUMS|publicado-pelo-script/);
  assert.equal(readFileSync(join(destino, ".publicado-pelo-script"), "utf8").trim(), "seuze-publicado");

  // Outra pessoa aprova um commit novo na origin; a cópia local fica atrás e não é alterada.
  const outro = join(base, "outro");
  git(base, "clone", "-q", origem, outro);
  git(outro, "config", "core.autocrlf", "false");
  writeFileSync(join(outro, "public", "novo.txt"), "versão nova");
  git(outro, "add", "-A");
  git(outro, "commit", "-q", "-m", "nova versão");
  git(outro, "push", "-q", "origin", "main");
  const localAntes = git(repo, "rev-parse", "main");

  const divergente = publicar(undefined, localAntes);
  assert.notEqual(divergente.status, 0);
  assert.match(divergente.stderr, /public de origin\/main diverge/);
  assert.equal(existsSync(`${destino}.anterior`), false);

  const segunda = publicar();
  assert.equal(segunda.status, 0, segunda.stderr);
  const versao2 = git(repo, "log", "-1", "--format=%h", "origin/main");
  assert.notEqual(versao1, versao2);
  assert.match(readFileSync(join(destino, "js", "versao.js"), "utf8"), new RegExp(versao2));
  assert.ok(existsSync(join(destino, "novo.txt")), "publicado é a origin/main");
  assert.match(readFileSync(join(`${destino}.anterior`, "js", "versao.js"), "utf8"), new RegExp(versao1));
  for (const pasta of [destino, `${destino}.anterior`]) {
    const integridade = rodar(BASH, ["-c", "sha256sum --check --quiet SHA256SUMS"], { cwd: pasta });
    assert.equal(integridade.status, 0, integridade.stderr);
  }
  assert.equal(existsSync(join(`${destino}.anterior`, "novo.txt")), false);
  assert.equal(git(repo, "rev-parse", "main"), localAntes, "a main local não foi alterada");
  assert.equal(git(repo, "status", "--porcelain"), "", "repositório sem alterações");

  const origemPublica = git(outro, "rev-parse", "HEAD");
  writeFileSync(join(outro, "relatorio.md"), "Documentação posterior");
  git(outro, "add", "relatorio.md");
  git(outro, "commit", "-q", "-m", "registro da rodada");
  git(outro, "push", "-q", "origin", "main");
  const fixada = publicar(undefined, origemPublica);
  assert.equal(fixada.status, 0, fixada.stderr);
  assert.match(readFileSync(join(destino, "js", "versao.js"), "utf8"), new RegExp(versao2));
});
