"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { verifyBuild } = require("./lib/build.cjs");
const reference = require("./reference-build-v6.json");

async function compare(baseUrl, outputDir, request) {
  await fs.mkdir(outputDir); // Uma coleta posterior deve preservar o JSON anterior.
  const result = await verifyBuild({ request, baseUrl, outputDir, expectedCommit: reference.sourceCommit });
  console.log(`${result.status} · ${result.counts.matched}/${result.total} · ${path.join(outputDir, "publicacao.json")}`);
  return { matched: 0, mismatch: 1, partial: 2 }[result.status];
}

async function main() {
  const [baseUrl, outputDir] = process.argv.slice(2);
  if (!baseUrl || !outputDir) throw new Error("Uso: node comparar-publicacao.cjs URL PASTA_NOVA");
  const request = await require("playwright").request.newContext();
  try { process.exitCode = await compare(baseUrl, outputDir, request); }
  finally { await request.dispose(); }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 3; });
module.exports = { compare };
