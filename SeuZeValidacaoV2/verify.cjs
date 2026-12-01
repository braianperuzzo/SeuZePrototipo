"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function filesIn(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return ["lib", "tests"].includes(entry.name) ? filesIn(target) : [];
    return entry.name.endsWith(".cjs") ? [target] : [];
  });
}

function execute(args) {
  const result = spawnSync(process.execPath, args, { cwd: __dirname, stdio: "inherit", shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

for (const file of filesIn(__dirname)) execute(["--check", file]);
const people = require("./personas.cjs");
const scenarios = [
  ...require("./scenarios.cjs"),
  ...require("./scenarios-personas.cjs"),
  ...require("./scenarios-regression.cjs"),
];
if (people.length !== 21 || new Set(people.map(p => p.id)).size !== 21) throw new Error("Catálogo de personas inconsistente.");
if (scenarios.length !== 40 || new Set(scenarios.map(s => s.id)).size !== 40) throw new Error("Catálogo de cenários inconsistente.");
const matriz = require("./expectativas-eventos.json");
if (Object.keys(matriz).length !== scenarios.length) throw new Error("Matriz de eventos incompleta");
for (const scenario of scenarios) {
  if (!Array.isArray(matriz[scenario.id])) throw new Error("Sem expectativa de eventos: " + scenario.id);
  if (typeof scenario.run !== "function") throw new Error(`Roteiro sem função: ${scenario.id}`);
  for (const id of scenario.personaIds || []) if (!people.some(p => p.id === id)) throw new Error(`Persona inexistente: ${id}`);
}
console.log("Sintaxe e catálogo conferidos: 21 personas, 31 cenários na bateria TCC e 9 cenários de base.");
execute(["--test", "tests/report.test.cjs", "tests/build.test.cjs"]);
