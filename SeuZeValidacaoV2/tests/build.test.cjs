"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createBuildVerifier } = require("../lib/build.cjs");
const { prepareLocalBuild } = require("../lib/local-build.cjs");
const realReference = require("../reference-build.json");
const finalReference = require("../reference-build-v6.json");
const { inventoryId } = require("../lib/local-build.cjs");
const { compare } = require("../comparar-publicacao.cjs");

const COMMIT = "cbb59deae90bee144e530270eaa9f1b21b4a7894";
const digest = (value) => createHash("sha256").update(value).digest("hex");
const marker = 'globalThis.SEUZE_VERSAO = "$Format:%h$";\n';
const expanded = 'globalThis.SEUZE_VERSAO = "cbb59de";\n';

function fixture(extra = {}) {
  const bodies = { "index.html": Buffer.from("<!doctype html><title>Teste</title>"), "js/versao.js": Buffer.from(marker), "css/tema claro.css": Buffer.from("body { color: black; }"), ...extra };
  const reference = {
    sourceCommit: COMMIT, repository: "https://example.invalid/referencia", sourceSubtree: "public/",
    files: Object.entries(bodies).map(([name, body]) => ({ path: name, sha256: digest(body), ...(name === "js/versao.js" ? { variants: [{ form: "checkout-marker", sha256: digest(marker) }, { form: "git-archive-substitution", sha256: digest(expanded) }] } : {}) })),
  };
  return { bodies, reference };
}

async function temporary(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "seuze-build-test-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}

function mockRequest(bodies, calls = [], { responses = {}, delayMs = 0, onActive = () => {} } = {}) {
  let active = 0;
  return {
    get: async (url, options) => {
      calls.push({ url, options });
      active += 1; onActive(active);
      try {
        if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
        const pathname = decodeURIComponent(new URL(url).pathname).replace(/^\/(?:prototipo\/)?/, "");
        const name = pathname || "index.html";
        const chosen = responses[name];
        if (chosen instanceof Error) throw chosen;
        const status = chosen?.status || 200;
        const body = chosen?.body === undefined ? bodies[name] : chosen.body;
        if (body === undefined && status === 200) throw new Error(`Mock não conhece ${name}`);
        return { status: () => status, body: async () => Buffer.from(body || ""), url: () => url };
      } finally { active -= 1; }
    },
  };
}

test("V6-11: candidato local identifica bytes binários e caminhos Unicode, sem atribuir commit", async t => {
  const folder = await temporary(t);
  const publicDir = path.join(folder, "public");
  const bodies = fixture({ "avatares/João.png": Buffer.from([0, 255, 13, 10, 10]) }).bodies;
  for (const [name, content] of Object.entries(bodies)) {
    const absolute = path.join(publicDir, name);
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, content);
  }
  const build = await prepareLocalBuild(publicDir);
  assert.match(build.candidateId, /^local-sha256-[a-f0-9]{64}$/);
  assert.equal((await prepareLocalBuild(publicDir)).candidateId, build.candidateId);
  const calls = [];
  const args = { baseUrl: "http://127.0.0.1:8186/", outputDir: path.join(folder, "output") };
  const matched = await build.verify({ ...args, request: mockRequest(bodies, calls) });
  assert.equal(matched.status, "matched");
  assert.equal(matched.sourceCommit, null);
  assert.ok(calls.some(({ url, options }) => url.endsWith("avatares/Jo%C3%A3o.png") && options.maxRedirects === 0));
  const different = { ...bodies, "avatares/João.png": Buffer.from([0, 255, 10, 10]) };
  assert.equal((await build.verify({ ...args, request: mockRequest(different) })).status, "mismatch");
  await fs.writeFile(path.join(publicDir, "avatares", "João.png"), different["avatares/João.png"]);
  assert.notEqual((await prepareLocalBuild(publicDir)).candidateId, build.candidateId);
  assert.throws(() => build.verify({ ...args, baseUrl: "https://example.invalid/" }), /127\.0\.0\.1/);
});

test("manifesto real tem 66 caminhos únicos e documenta as duas formas da versão", () => {
  assert.equal(realReference.sourceCommit, COMMIT);
  assert.equal(realReference.files.length, 66);
  assert.equal(new Set(realReference.files.map((file) => file.path)).size, 66);
  assert.ok(realReference.files.every((file) => /^[a-f0-9]{64}$/.test(file.sha256)));
  const version = realReference.files.find((file) => file.path === "js/versao.js");
  assert.deepEqual(version.variants.map((variant) => variant.form), ["checkout-marker", "git-archive-substitution"]);
  assert.equal(version.variants[0].sha256, version.sha256);
  assert.notEqual(version.variants[0].sha256, version.variants[1].sha256);
});

test("V6-12: inventário definitivo e comparação isolada sem jornadas", async t => {
  const { files, fileCount, candidateId, totalBytes } = finalReference;
  assert.equal(fileCount, files.length);
  assert.equal(candidateId, inventoryId(files));
  assert.deepEqual(files.map(file => file.path), files.map(file => file.path).sort());
  assert.equal(totalBytes, files.reduce((sum, file) => sum + file.size, 0));
  assert.deepEqual(files.filter(file => file.variants).map(file => file.path), ["js/versao.js"]);
  const folder = path.join(await temporary(t), "publicacao");
  const calls = [];
  const request = mockRequest({}, calls, { responses: { "index.html": { status: 503 }, "js/versao.js": { status: 503 } } });
  assert.equal(await compare("https://example.test/", folder, request), 2);
  const result = JSON.parse(await fs.readFile(path.join(folder, "publicacao.json")));
  assert.deepEqual([result.sourceCommit, result.referenceCandidateId, result.total], [finalReference.sourceCommit, candidateId, fileCount]);
  assert.equal(result.verifiedCandidateId, null);
  assert.ok(calls.every(call => call.options.maxRedirects === 0));
  await assert.rejects(compare("https://example.test/", folder, request), { code: "EEXIST" });
});

test("compara todos os bytes, usa a raiz para index e salva publicacao.json", async (t) => {
  const { bodies, reference } = fixture(), calls = [];
  const outputDir = await temporary(t);
  const result = await createBuildVerifier(reference)({ request: mockRequest(bodies, calls), baseUrl: "https://example.test/prototipo/?relogio=teste#alvo", outputDir, expectedCommit: COMMIT });
  assert.equal(result.status, "matched");
  assert.deepEqual(result.counts, { matched: 3, mismatch: 0, unavailable: 0, skipped: 0 });
  assert.equal(calls[0].url, "https://example.test/prototipo/");
  assert.equal(calls[1].url, "https://example.test/prototipo/js/versao.js");
  assert.equal(calls[2].url, "https://example.test/prototipo/css/tema%20claro.css");
  assert.ok(calls.every((call) => call.options.failOnStatusCode === false && call.options.maxRetries === 0 && call.options.timeout <= 15000));
  assert.equal(result.rawVersionDeclaration, marker.trim());
  assert.equal(result.versionForm, "checkout-marker");
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(outputDir, "publicacao.json"), "utf8")), result);
});

test("conteúdo alterado produz mismatch e conserva os dois hashes", async (t) => {
  const { bodies, reference } = fixture();
  const result = await createBuildVerifier(reference)({ request: mockRequest(bodies, [], { responses: { "css/tema claro.css": { body: "alterado" } } }), baseUrl: "https://example.test/prototipo/", outputDir: await temporary(t), expectedCommit: COMMIT });
  assert.equal(result.status, "mismatch");
  const file = result.files.find((entry) => entry.path === "css/tema claro.css");
  assert.equal(file.httpStatus, 200);
  assert.equal(file.expectedSha256, digest(bodies[file.path]));
  assert.equal(file.observedSha256, digest("alterado"));
  assert.equal(file.status, "mismatch");
});

test("aceita somente a substituição de versão documentada e a lê sem eval", async (t) => {
  const { bodies, reference } = fixture();
  const result = await createBuildVerifier(reference)({ request: mockRequest(bodies, [], { responses: { "js/versao.js": { body: expanded } } }), baseUrl: "https://example.test/prototipo/index.html", outputDir: await temporary(t), expectedCommit: COMMIT });
  assert.equal(result.status, "matched");
  assert.equal(result.rawVersionDeclaration, expanded.trim());
  assert.equal(result.rawVersionFileSha256, digest(expanded));
  assert.equal(result.versionForm, "git-archive-substitution");
  assert.equal(result.files.find((file) => file.path === "js/versao.js").matchedVariant, "git-archive-substitution");
});

test("entrada e versão bloqueadas deixam parcial e cancelam requisições restantes", async (t) => {
  const { reference } = fixture();
  const calls = [];
  const request = { get: async (url) => { calls.push(url); throw new Error("Rede bloqueada"); } };
  const result = await createBuildVerifier(reference)({ request, baseUrl: "https://example.test/prototipo/", outputDir: await temporary(t), expectedCommit: COMMIT });
  assert.equal(result.status, "partial");
  assert.equal(calls.length, 2);
  assert.deepEqual(result.counts, { matched: 0, mismatch: 0, unavailable: 2, skipped: 1 });
  assert.match(result.stopReason, /canceladas/);
});

test("HTTP não comparável é indisponibilidade, sem inventar divergência de hash", async (t) => {
  const { bodies, reference } = fixture();
  const result = await createBuildVerifier(reference)({ request: mockRequest(bodies, [], { responses: { "css/tema claro.css": { status: 404, body: "Não encontrado" } } }), baseUrl: "https://example.test/prototipo/", outputDir: await temporary(t), expectedCommit: COMMIT });
  assert.equal(result.status, "partial");
  assert.equal(result.counts.unavailable, 1);
  assert.equal(result.counts.mismatch, 0);
  const file = result.files.find((entry) => entry.httpStatus === 404);
  assert.equal(file.observedSha256, null);
});

test("não atribui a correspondência a um commit diferente do manifesto", async (t) => {
  const { bodies, reference } = fixture();
  const requested = "a".repeat(40);
  const result = await createBuildVerifier(reference)({ request: mockRequest(bodies), baseUrl: "https://example.test/prototipo/", outputDir: await temporary(t), expectedCommit: requested });
  assert.equal(result.status, "partial");
  assert.equal(result.counts.matched, 3);
  assert.equal(result.sourceCommit, COMMIT);
  assert.equal(result.comparisonReference.matchesRequestedCommit, false);
  assert.equal(result.comparisonReference.requestedCommit, requested);
});

test("o prazo global encerra a coleta mesmo se o mock ignorar o timeout individual", async (t) => {
  const { reference } = fixture();
  const started = Date.now();
  const result = await createBuildVerifier(reference, { budgetMs: 30, requestTimeoutMs: 15 })({ request: { get: () => new Promise(() => {}) }, baseUrl: "https://example.test/prototipo/", outputDir: await temporary(t), expectedCommit: COMMIT });
  assert.equal(result.status, "partial");
  assert.equal(result.counts.skipped, 1);
  assert.ok(Date.now() - started < 2000, "não deve aguardar os 60s de produção");
});

test("após a entrada usa no máximo quatro GETs concorrentes", async (t) => {
  const extra = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`js/parte-${i}.js`, Buffer.from(`parte ${i}`)]));
  const { bodies, reference } = fixture(extra);
  const calls = [];
  let peak = 0;
  const result = await createBuildVerifier(reference)({ request: mockRequest(bodies, calls, { delayMs: 5, onActive: (active) => { peak = Math.max(peak, active); } }), baseUrl: "https://example.test/prototipo/", outputDir: await temporary(t), expectedCommit: COMMIT });
  assert.equal(result.status, "matched");
  assert.equal(calls.length, reference.files.length);
  assert.equal(peak, 4);
});

test("rejeita URL com credenciais ou protocolo inadequado antes de qualquer GET", async (t) => {
  const { reference } = fixture();
  const verify = createBuildVerifier(reference);
  const request = { get: () => { throw new Error("Não deveria requisitar"); } };
  const outputDir = await temporary(t);
  await assert.rejects(verify({ request, baseUrl: "https://user:pass@example.test/", outputDir }), /sem credenciais/);
  await assert.rejects(verify({ request, baseUrl: "file:///tmp/index.html", outputDir }), /HTTP/);
});
