"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { createBuildVerifier } = require("./build.cjs");

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

// Mesma identidade para o inventário público do Git e para a coleta local.
function inventoryId(sortedFiles) {
  return "local-sha256-" + sha256(JSON.stringify(sortedFiles.map(({ path, sha256 }) => ({ path, sha256 }))));
}

function localTarget(value) {
  const url = new URL(value);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.pathname !== "/" || url.username || url.password) {
    throw new Error("--local-build exige uma URL de raiz HTTP em 127.0.0.1, sem credenciais.");
  }
  return url.href;
}

async function prepareLocalBuild(publicDir) {
  async function read(directory, prefix = "") {
    const files = [];
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) files.push(...await read(absolute, relative + "/"));
      else if (entry.isFile()) files.push({ path: relative, sha256: sha256(await fs.readFile(absolute)) });
      else throw new Error(`Entrada não regular em public: ${relative}`);
    }
    return files;
  }
  const files = await read(publicDir);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const candidateId = inventoryId(files);
  const verify = createBuildVerifier({
    sourceCommit: null, files,
    scope: "Inventário dos arquivos regulares em public e comparação HTTP dos bytes antes e depois da rodada. A entrada index.html é comparada com a rota raiz.",
  }, { local: true });
  return {
    candidateId, files,
    verify: ({ baseUrl, ...options }) => verify({ ...options, baseUrl: localTarget(baseUrl) }),
  };
}

module.exports = { localTarget, prepareLocalBuild, inventoryId };
