"use strict";

// Lê os objetos do commit, inclusive binários. Não usa a cópia de trabalho.
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { resolve } = require("node:path");
const { writeFileSync } = require("node:fs");
const { inventoryId } = require("../SeuZeValidacaoV2/lib/local-build.cjs");

const root = resolve(__dirname, "..");
const git = (...args) => execFileSync("git", ["-c", "core.abbrev=7", ...args], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

function generate(sourceCommit) {
  if (!/^[0-9a-f]{40}$/.test(sourceCommit)) throw new Error("Informe o SHA completo do commit da aplicação.");
  const tree = git("rev-parse", sourceCommit + ":public").toString().trim();
  const short = git("log", "-1", "--format=%h", sourceCommit).toString().trim();
  const files = git("ls-tree", "-rz", tree).toString("utf8").split("\0").filter(Boolean).map(entry => {
    const match = /^100(?:644|755) blob ([0-9a-f]{40})\t([^\r\n]+)$/u.exec(entry);
    if (!match) throw new Error("Entrada pública não regular no commit.");
    const [, blob, path] = match;
    const bytes = git("cat-file", "blob", blob);
    const file = { path, size: bytes.length, sha256: hash(bytes) };
    if (path === "js/versao.js") {
      const source = bytes.toString("utf8");
      const marker = "$Format:%h$";
      if (source.split(marker).length !== 2 || !source.includes('globalThis.SEUZE_VERSAO = "' + marker + '";')) {
        throw new Error("Declaração de versão diferente do contrato do git archive.");
      }
      const exported = Buffer.from(source.replace(marker, short));
      file.variants = [{ form: "checkout-marker", size: bytes.length, sha256: file.sha256 },
        { form: "git-archive-substitution", size: exported.length, sha256: hash(exported) }];
    }
    return file;
  }).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return {
    schemaVersion: 1, release: "V6-12", referenceDate: "2026-12-02", repository: "https://github.com/braianperuzzo/SeuZePrototipo",
    sourceCommit, sourceTree: tree, sourceSubtree: "public/", sourceCommitDate: git("log", "-1", "--format=%cI", sourceCommit).toString().trim(),
    candidateId: inventoryId(files), fileCount: files.length, totalBytes: files.reduce((sum, file) => sum + file.size, 0),
    scope: "Candidato V6-12. Inventário de public/ no commit indicado. A raiz serve index.html. A única substituição prevista é export-subst em js/versao.js.",
    files,
  };
}

if (require.main === module) {
  const [commit, output] = process.argv.slice(2);
  if (!output) throw new Error("Uso: node scripts/gerar-referencia-v6.cjs SHA_COMPLETO NOVO_ARQUIVO_JSON");
  writeFileSync(output, JSON.stringify(generate(commit), null, 2) + "\n", { flag: "wx" });
}
