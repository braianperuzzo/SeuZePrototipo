"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");

const sha256 = (body) => createHash("sha256").update(body).digest("hex");
const errorText = (error) => String(error?.message || error).slice(0, 2000);

function normalizedBaseUrl(value) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new TypeError("A publicação deve usar URL HTTP(S) sem credenciais.");
  }
  url.search = "";
  url.hash = "";
  if (/\/index\.html$/i.test(url.pathname)) url.pathname = url.pathname.slice(0, -"index.html".length);
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url;
}

function validateReference(reference, local) {
  if (!reference || !(local ? reference.sourceCommit === null : /^[a-f0-9]{40}$/i.test(reference.sourceCommit || "")) || !Array.isArray(reference.files) || !reference.files.length) {
    throw new TypeError("Manifesto de referência inválido.");
  }
  const paths = new Set();
  for (const file of reference.files) {
    if (typeof file.path !== "string" || /[\\\x00-\x1f]/.test(file.path)
      || file.path.split("/").some((part) => !part || part === "." || part === "..")
      || /^[a-z][a-z\d+.-]*:/i.test(file.path) || !/^[a-f0-9]{64}$/i.test(file.sha256 || "")
      || paths.has(file.path)) throw new TypeError("Arquivo inválido ou repetido no manifesto de referência.");
    paths.add(file.path);
    for (const variant of file.variants || []) {
      if (file.path !== "js/versao.js" || !/^[a-f0-9]{64}$/i.test(variant.sha256 || "") || typeof variant.form !== "string") {
        throw new TypeError("Variante inválida no manifesto de referência.");
      }
    }
  }
  if (!paths.has("index.html") || !paths.has("js/versao.js")) throw new TypeError("O manifesto deve conter index.html e js/versao.js.");
  return reference;
}

// A fábrica permite testar o mesmo algoritmo com corpos pequenos conhecidos,
// sem empacotar uma cópia do protótipo nem acessar a internet nos testes.
function createBuildVerifier(reference, options = {}) {
  const manifest = validateReference(JSON.parse(JSON.stringify(reference)), options.local);
  const budgetMs = Math.max(1, Math.min(Number(options.budgetMs) || 60000, 60000));
  const requestTimeoutMs = Math.max(1, Math.min(Number(options.requestTimeoutMs) || 15000, 15000));
  const concurrency = Math.max(1, Math.min(Math.floor(Number(options.concurrency) || 4), 4));

  return async function verify({ request, baseUrl, outputDir, expectedCommit }) {
    if (!request || typeof request.get !== "function") throw new TypeError("Informe um APIRequestContext com request.get.");
    if (typeof outputDir !== "string" || !outputDir) throw new TypeError("Informe a pasta de saída da rodada.");
    const base = normalizedBaseUrl(baseUrl);
    const started = Date.now();
    const deadline = started + budgetMs;
    const rows = new Map();
    const requestedCommit = expectedCommit == null ? manifest.sourceCommit : String(expectedCommit);
    const referenceMatchesRequested = requestedCommit?.toLowerCase() === manifest.sourceCommit?.toLowerCase();
    let rawVersionDeclaration = null;
    let rawVersionFileSha256 = null;
    let versionForm = null;
    let stopReason = null;
    const limitations = [
      manifest.scope || "A comparação cobre somente os arquivos estáticos enumerados no manifesto.",
      "Um resultado matched confirma os bytes observados desses arquivos contra a referência, incluindo as variantes documentadas de js/versao.js. Não prova o backend, configurações ou restante do servidor.",
      "Os arquivos são buscados por GET durante a rodada; uma publicação alterada durante a coleta pode produzir versões misturadas.",
      "A declaração de versão é lida como texto, sem executar ou avaliar JavaScript.",
    ];

    const entry = new URL(base.href);
    if (options.local) entry.search = new URL(baseUrl).search;
    const targetUrl = (file) => file.path === "index.html" ? entry.href
      : new URL(file.path.split("/").map(encodeURIComponent).join("/"), base).href;
    const emptyRow = (file, status, error) => ({
      path: file.path, status, httpStatus: null, expectedSha256: file.sha256, observedSha256: null,
      requestedUrl: targetUrl(file), matchedVariant: null, error,
    });
    const bounded = async (promise) => {
      const remaining = deadline - Date.now();
      let timer;
      try {
        return await Promise.race([
          promise,
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Limite global da verificação de publicação atingido.")), Math.max(0, remaining)); }),
        ]);
      } finally { clearTimeout(timer); }
    };
    const readFile = async (file) => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return emptyRow(file, "skipped", "Não iniciado: limite global de tempo atingido.");
      const row = emptyRow(file, "unavailable", null);
      try {
        // O timeout de cada GET nunca ultrapassa o restante do orçamento global.
        // Não descartamos o contexto, pois ele pertence ao chamador.
        const response = await bounded(request.get(row.requestedUrl, {
          timeout: Math.min(requestTimeoutMs, remaining), failOnStatusCode: false, maxRetries: 0,
          ...(options.local || manifest.release === "V6-12" ? { maxRedirects: 0 } : {}),
          headers: { "Cache-Control": "no-cache" },
        }));
        row.httpStatus = response.status();
        if (typeof response.url === "function") row.finalUrl = response.url();
        if (row.httpStatus < 200 || row.httpStatus >= 300) {
          row.error = `HTTP ${row.httpStatus}: não foi possível comparar o corpo esperado.`;
          return row;
        }
        const body = await bounded(response.body());
        row.observedSize = body.length;
        row.observedSha256 = sha256(body);
        const variant = (file.variants || []).find((item) => item.sha256.toLowerCase() === row.observedSha256);
        row.status = row.observedSha256 === file.sha256.toLowerCase() || variant ? "matched" : "mismatch";
        row.matchedVariant = variant?.form || (row.status === "matched" ? "reference" : null);
        if (row.status === "mismatch") row.error = "O SHA-256 observado difere das formas aceitas no manifesto.";
        if (file.path === "js/versao.js") {
          const source = body.toString("utf8");
          const declaration = source.match(/^\s*(?:globalThis|window|self)\s*\.\s*SEUZE_VERSAO\s*=[^\r\n]*/m);
          rawVersionDeclaration = declaration ? declaration[0].trim().slice(0, 16384) : null;
          rawVersionFileSha256 = row.observedSha256;
          versionForm = row.matchedVariant || "unrecognized";
        }
        return row;
      } catch (error) {
        row.error = errorText(error);
        return row;
      }
    };

    // A URL raiz serve index.html em hospedagens que não expõem /index.html.
    // Verifique primeiro a entrada e a versão antes das demais requisições.
    const initialFiles = ["index.html", "js/versao.js"].map((name) => manifest.files.find((file) => file.path === name));
    const initial = await Promise.all(initialFiles.map(readFile));
    initial.forEach((row) => rows.set(row.path, row));
    const pending = manifest.files.filter((file) => !rows.has(file.path));
    if (initial.every((row) => row.status === "unavailable" || row.status === "skipped")) {
      stopReason = "Entrada e declaração de versão indisponíveis; as requisições restantes foram canceladas antes de iniciar.";
    } else {
      let next = 0;
      const worker = async () => {
        while (next < pending.length && Date.now() < deadline) {
          const file = pending[next++];
          const row = await readFile(file);
          rows.set(file.path, row);
        }
      };
      await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
    }
    if (!stopReason && rows.size < manifest.files.length) stopReason = "Limite global de tempo atingido; as requisições ainda não iniciadas foram canceladas.";
    for (const file of manifest.files) {
      if (!rows.has(file.path)) rows.set(file.path, emptyRow(file, "skipped", stopReason || "Não iniciado."));
    }
    const files = manifest.files.map((file) => rows.get(file.path));
    const counts = { matched: 0, mismatch: 0, unavailable: 0, skipped: 0 };
    files.forEach((file) => { counts[file.status] += 1; });
    const status = !referenceMatchesRequested ? "partial" : counts.mismatch > 0 ? "mismatch"
      : counts.matched === files.length ? "matched" : "partial";
    if (!referenceMatchesRequested) limitations.push(`O commit solicitado (${requestedCommit}) difere da referência embarcada (${manifest.sourceCommit}); a correspondência dos arquivos não confirma o commit solicitado.`);
    const result = {
      schemaVersion: 1, status, startedAt: new Date(started).toISOString(), finishedAt: new Date().toISOString(),
      durationMs: Date.now() - started, baseUrl: base.href, total: files.length, counts,
      repository: manifest.repository || null, sourceCommit: manifest.sourceCommit,
      ...(manifest.candidateId ? { referenceCandidateId: manifest.candidateId,
        verifiedCandidateId: status === "matched" ? manifest.candidateId : null } : {}),
      comparisonReference: { requestedCommit, sourceCommit: manifest.sourceCommit, matchesRequestedCommit: referenceMatchesRequested, sourceSubtree: manifest.sourceSubtree || "public/" },
      rawVersionDeclaration, rawVersionFileSha256, versionForm, stopReason,
      policy: { method: "GET", concurrency, requestTimeoutMs, globalBudgetMs: budgetMs }, limitations, files,
    };
    await fs.mkdir(outputDir, { recursive: true });
    await fs.writeFile(path.join(outputDir, "publicacao.json"), JSON.stringify(result, null, 2) + "\n", "utf8");
    return result;
  };
}

function verifyBuild(options) {
  const historical = require("../reference-build.json");
  const manifest = options.expectedCommit?.toLowerCase() === historical.sourceCommit
    ? historical : require("../reference-build-v6.json");
  return createBuildVerifier(manifest)(options);
}
module.exports = { verifyBuild, createBuildVerifier };
