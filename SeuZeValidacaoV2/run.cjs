"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { randomBytes } = require("node:crypto");
const { validateFile, writeReport } = require("./lib/report.cjs");
const { createHarness } = require("./lib/browser.cjs");
const { verifyBuild } = require("./lib/build.cjs");
const { localTarget, prepareLocalBuild } = require("./lib/local-build.cjs");
const { createCoverage, CASES, MANUAL_M01 } = require("./lib/coverage.cjs");
const personas = require("./personas.cjs");
const BASE_LINKS = {
  "cadastro-descoberta-sem-cidade": { cases: ["M03", "M02"], requirements: ["A08", "A12"] },
  "cadastro-descoberta-com-cidade": { cases: ["M03", "M02"], requirements: ["A08", "A12"] },
  "cadastro-descoberta-individual": { cases: ["M03", "M02"], requirements: ["A08", "A12"] },
  "cadastro-profissional-completo": { cases: ["M03"], requirements: ["A07", "A08"] },
  "pro-perspectiva-cliente": { cases: ["M04"], requirements: ["A06", "A12"] },
  "pro-sem-cadastro-profissional": { cases: ["M04", "M03"], requirements: ["A06", "A08"] },
  "pro-profissional-habilitado": { cases: ["M04"], requirements: ["A06"] },
  "jornada-bruno-lia": { cases: [], requirements: ["A01", "A05", "A10", "A11"] },
  "contestacao-valor-operacao": { cases: [], requirements: ["A04", "A10"] },
};
const baseline = require("./scenarios.cjs").map((item) => ({ ...item, group: "base", ...BASE_LINKS[item.id] }));
const scenarios = [...baseline, ...require("./scenarios-personas.cjs"), ...require("./scenarios-regression.cjs")];

const EXPECTED_COMMIT = require("./reference-build-v6.json").sourceCommit;
const DEFAULT_URL = "https://zetech.pythonanywhere.com/";
const SERVICE_CLOCK = "2026-12-02T10:00";
const STATUS = { pass: "APROVADO", fail: "FALHOU", blocked: "BLOQUEADO", partial: "PARCIAL" };
const LIMITATIONS = [
  "Execução automatizada com dados fictícios; não é pesquisa com usuários nem validação humana de usabilidade.",
  "Viewport estreito é simulação de tamanho de tela no computador, não homologação em celular físico.",
  "Pagamentos, repasses, aprovação profissional e assinatura Pro são simulados pelo protótipo; não movimentam dinheiro.",
  "O relógio do navegador e o parâmetro relogio são controlados para tornar as agendas reproduzíveis. Eventos horaReal/duração exportados pelo app também sofrem esse controle e não medem tempo humano. Os horários do relatório são do computador executor.",
  "Microfone real, transcrição PT-BR, geolocalização física, teclado virtual, zoom nativo, TalkBack e VoiceOver não são cobertos.",
  "Capturas ajudam a revisar a interface, mas este pacote não faz comparação visual automática com uma imagem de referência.",
  "Cada roteiro declara sua preparação. Perfis ou pedidos preparados não representam ações realizadas do início ao fim nessa rodada.",
  "O risco de pagamento por fora da plataforma continua como hipótese de negócio a avaliar; testes de interface não o validam.",
  "Uma associação a A01–A14 indica cobertura relacionada, não aprovação integral do requisito. A matriz apresenta o alcance e as pendências.",
  "Idade, ocupação e contexto dos perfis de ensaio orientam tarefas propostas. Não são dados de pessoas recrutadas; SIM-C01 não é o registro C01 da pesquisa anterior.",
];

async function replaceJson(file, value) {
  const temporary = `${file}.tmp-${randomBytes(8).toString("hex")}`;
  try {
    await fs.writeFile(temporary, JSON.stringify(value, null, 2), "utf8");
    await fs.rename(temporary, file);
  } finally {
    await fs.unlink(temporary).catch(() => {});
  }
}

function writeCheckpoint(outputDir, runInfo, results) {
  return replaceJson(path.join(outputDir, "checkpoint.json"), { runInfo, results });
}

async function identifyLocalBuild({ outputDir, local, verifyLocal }) {
  const before = await verifyLocal("candidato-antes");
  const verification = {
    status: before.status === "matched" ? "partial" : before.status, sourceCommit: null,
    scope: "candidato_local", inventoryId: local.candidateId,
    candidateId: before.status === "matched" ? local.candidateId : null,
    before: { status: before.status, total: before.total, evidence: "candidato-antes/publicacao.json" },
    reason: "Comparação da publicação dispensada. O resultado local depende das verificações antes e depois.",
  };
  await replaceJson(path.join(outputDir, "publicacao.json"), verification);
  return verification;
}

async function finalizeRun({ outputDir, runInfo, results, local, verifyLocal, publicDir }) {
  if (local) {
    const verification = runInfo.buildVerification;
    try {
      const after = await verifyLocal("candidato-depois");
      verification.after = { status: after.status, total: after.total, evidence: "candidato-depois/publicacao.json" };
    } catch (error) {
      verification.after = { status: "partial", error: error.message };
    }
    let sameInventory = null;
    try {
      sameInventory = (await prepareLocalBuild(publicDir)).candidateId === local.candidateId;
    } catch (error) {
      verification.after.inventoryError = error.message;
    }
    verification.after.sameInventory = sameInventory;

    const comparisons = [verification.before.status, verification.after.status];
    verification.status = sameInventory === false || comparisons.includes("mismatch") ? "mismatch"
      : sameInventory && comparisons.every((status) => status === "matched") ? "matched" : "partial";
    verification.verifiedCandidateId = verification.status === "matched" ? local.candidateId : null;
    verification.reason = verification.verifiedCandidateId
      ? "Candidato local conferido via HTTP antes e depois. A comparação da publicação foi dispensada."
      : "Identidade local integral não demonstrada. A comparação da publicação foi dispensada.";

    const finalFields = { status: verification.status, verifiedCandidateId: verification.verifiedCandidateId };
    const root = await fs.realpath(outputDir);
    for (const result of results) {
      if (!result.buildVerification) continue;
      Object.assign(result.buildVerification, finalFields);
      const artifact = result.artifacts.find(({ kind, path: relative }) => kind === "metadata" && path.posix.basename(relative) === "resultado.json");
      if (!artifact) continue;
      const file = path.join(root, await validateFile(root, artifact.path));
      // Preserve o conteúdo gravado ao concluir o cenário, salvo os campos finais de identificação.
      const saved = JSON.parse(await fs.readFile(file, "utf8"));
      Object.assign(saved.buildVerification, finalFields);
      await replaceJson(file, saved);
    }
    await replaceJson(path.join(outputDir, "publicacao.json"), verification);
    console.log(`Identificação local final: ${verification.status}`);
  }
  runInfo.finishedAt = new Date().toISOString();
  runInfo.coverage = createCoverage(scenarios, results);
  await fs.writeFile(path.join(outputDir, "cobertura.json"), JSON.stringify(runInfo.coverage, null, 2), "utf8");
  await writeCheckpoint(outputDir, runInfo, results);
  return writeReport({ outputDir, runInfo, results });
}

function argumentsFor(argv) {
  const options = { browser: "chromium", suite: "tcc", theme: "mixed", desktop: false, matrix: false, headless: false, list: false, help: false, url: DEFAULT_URL, expectedCommit: EXPECTED_COMMIT, scenario: null, timeout: 240000, skipBuild: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (["--desktop", "--matrix", "--headless", "--list", "--help"].includes(flag)) options[flag.slice(2)] = true;
    else if (flag === "--gravacao-tecnica") options.gravacaoTecnica = true;
    else if (flag === "--skip-build") options.skipBuild = true;
    else if (flag === "--local-build") options.localBuild = true;
    else if (["--browser", "--suite", "--theme", "--url", "--expected-commit", "--scenario", "--timeout"].includes(flag)) {
      const value = argv[++i];
      if (!value || value.startsWith("--")) throw new Error(`Informe o valor de ${flag}.`);
      options[flag === "--expected-commit" ? "expectedCommit" : flag.slice(2)] = value;
    } else throw new Error(`Opção desconhecida: ${flag}. Use --help.`);
  }
  if (!["chromium", "firefox", "webkit", "all"].includes(options.browser)) throw new Error("Navegador deve ser chromium, firefox, webkit ou all.");
  if (!["tcc", "personas", "regressao", "base", "completa"].includes(options.suite)) throw new Error("Bateria deve ser tcc, personas, regressao, base ou completa.");
  if (!["mixed", "light", "dark", "auto"].includes(options.theme)) throw new Error("Tema deve ser mixed, light, dark ou auto.");
  options.timeout = Number(options.timeout);
  if (!Number.isFinite(options.timeout) || options.timeout < 10000 || options.timeout > 600000) throw new Error("--timeout deve estar entre 10000 e 600000 milissegundos.");
  const url = new URL(options.url);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Use uma URL HTTP(S) sem credenciais.");
  if (options.localBuild && (!options.skipBuild || argv.includes("--expected-commit"))) {
    throw new Error("Use --local-build com --skip-build e sem --expected-commit.");
  }
  options.url = options.localBuild ? localTarget(url) : url.href;
  return options;
}

function help() {
  console.log(`Seu Zé | validação TCC, pacote 2\n\nUso: node run.cjs [opções]\n  --list                    Lista todos os cenários e suas baterias\n  --suite NOME              tcc (padrão, 31), personas, regressao, base ou completa\n  --desktop                 Todos em 1280 x 860\n  --matrix                  Repete a bateria em 360, 375, 412 e 1280 pixels\n  --theme NOME              mixed (padrão), light, dark ou auto\n  --browser NOME            chromium (padrão), firefox, webkit ou all\n  --headless                Executa sem janela visível\n  --scenario ID,ID          Executa apenas os cenários informados\n  --url URL                 Alvo explícito (padrão ${DEFAULT_URL})\n  --expected-commit SHA     Referência para conferir versão publicada\n  --gravacao-tecnica         Inclui vídeo e trace brutos com os dados fictícios digitados\n  --skip-build              Dispensa comparação dos arquivos publicados\n  --local-build             Confere a pasta public local via HTTP antes e depois (com --skip-build)\n  --timeout MILISSEGUNDOS   Limite por cenário (padrão 240000)\n\nPor padrão, as personas alternam dimensões e temas para ampliar a amostra visual. Isso não é uma matriz completa de compatibilidade.\nSaída: resultados, relatório e ZIP por rodada.`);
}

async function executeScenario({ browser, browserName, profile, scenario, options, outputDir, targetUrl, ordinal, buildVerification }) {
  const started = Date.now();
  const result = {
    id: `${browserName}-${profile.id}-${scenario.id}`, title: scenario.title, persona: scenario.persona,
    browser: `${browserName} ${browser.version()}`, viewport: { ...profile.viewport }, status: "pass",
    startedAt: new Date(started).toISOString(), finishedAt: null, durationMs: 0, build: "não lida",
    checks: [], observations: [], errors: [], artifacts: [], sourceFeedback: scenario.sourceFeedback || [],
    group: scenario.group, personaIds: scenario.personaIds || [], personaDetails: personas.filter((p) => (scenario.personaIds || []).includes(p.id)),
    requirements: scenario.requirements || [], cases: scenario.cases || [], preparation: scenario.preparation || "Contexto isolado; preparação descrita nos passos.",
    theme: profile.theme, steps: [], findings: [], buildVerification,
  };
  const artifactDir = path.posix.join("casos", `${String(ordinal).padStart(3, "0")}-${scenario.id.slice(0, 34)}-${browserName.slice(0, 3)}-${profile.id}`);
  const absolute = path.join(outputDir, artifactDir);
  await fs.mkdir(absolute, { recursive: true });
  let context, page, harness, workPromise, traceStarted = false, timer, timedOut = false, appLoaded = false;
  const videos = [];
  const logs = [];
  const pageErrors = [];
  const log = (type, message) => logs.push({ at: new Date().toISOString(), type, message: String(message) });
  const add = (kind, label, name) => result.artifacts.push({ kind, label, path: path.posix.join(artifactDir, name) });
  const incomplete = (name, error) => {
    result.errors.push(`${name}: ${error.message || error}`);
    result.checks.push({ name, status: "fail", detail: String(error.message || error) });
    if (result.status === "pass") result.status = "partial";
  };
  try {
    context = await browser.newContext({
      viewport: profile.viewport, locale: "pt-BR", timezoneId: "America/Sao_Paulo", colorScheme: profile.theme === "dark" || profile.theme === "auto" ? "dark" : "light",
      reducedMotion: "reduce", acceptDownloads: true, deviceScaleFactor: 1,
      recordVideo: options.gravacaoTecnica ? { dir: path.join(absolute, "video-temp"), size: profile.viewport } : undefined,
    });
    if (options.gravacaoTecnica) {
      await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
      traceStarted = true;
    }
    context.on("page", (opened) => {
      const recording = opened.video();
      if (recording) videos.push(recording);
      opened.on("pageerror", (error) => { pageErrors.push(error.message); log("pageerror", error.message); });
      opened.on("console", (message) => { if (["error", "warning"].includes(message.type())) log(`console-${message.type()}`, message.text()); });
      opened.on("requestfailed", (request) => log("requestfailed", `${request.method()} ${request.url()} ${request.failure()?.errorText || ""}`));
      opened.on("response", (response) => { if (response.status() >= 400) log("http-error", `${response.status()} ${response.url()}`); });
    });
    page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(45000);
    await context.addInitScript(({ candidateId, origin }) => {
      if (window.location.origin !== origin) return;
      window.SEUZE_RELOGIO_KIT = true;
      window.SEUZE_CANDIDATO_KIT = candidateId;
    }, { candidateId: buildVerification.candidateId ?? null, origin: new URL(targetUrl).origin });
    await page.clock.install({ time: new Date("2026-12-02T10:00:00-03:00") });
    harness = createHarness({ page, result, outputDir, artifactDir });
    const work = async () => {
      const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
      if (!response || !response.ok()) throw new Error(`A página retornou HTTP ${response?.status() ?? "indisponível"}.`);
      await page.waitForFunction(() => Boolean(window.SeuZe?.app?.sessao && window.SeuZe?.app?.filasVazias), null, { timeout: 25000 });
      appLoaded = true;
      await harness.settle();
      result.build = await page.evaluate(() => {
        const value = globalThis.SEUZE_VERSAO;
        return typeof value === "string" && value && !value.startsWith("$Format") ? value : "local";
      });
      if (result.build === "local") {
        harness.note("Identificador visual local. Consulte publicacao.json para a comparação independente dos arquivos; a rastreabilidade é apresentada separadamente do resultado funcional.");
      } else if (!options.skipBuild && !options.expectedCommit.startsWith(result.build) && !result.build.startsWith(options.expectedCommit)) {
        harness.note(`Versão observada ${result.build}; referência ${options.expectedCommit}. A comparação de conteúdo consta em publicacao.json.`);
      }
      await harness.participant();
      await harness.control(({ light: "Claro", dark: "Escuro", auto: "Automático" })[profile.theme]);
      await harness.capture("Início do cenário, contexto isolado");
      await scenario.run(harness);
      await harness.settle();
      await page.evaluate(() => window.SeuZe.app.gravado());
      await harness.capture("Estado final observado");
      harness.check("Sem exceções JavaScript não tratadas", pageErrors.length === 0, pageErrors.join("\n"));
    };
    workPromise = work();
    await Promise.race([
      workPromise,
      new Promise((_, reject) => { timer = setTimeout(() => { timedOut = true; reject(new Error(`Limite de ${options.timeout / 1000}s atingido; cenário interrompido.`)); }, options.timeout); }),
    ]);
  } catch (error) {
    clearTimeout(timer);
    result.status = appLoaded ? "fail" : "blocked";
    result.errors.push(`${error.name || "Erro"}: ${error.message}`);
    result.checks.push({ name: "Conclusão do roteiro", status: "fail", detail: error.message });
    if (timedOut && page) {
      // Fechar a página cancela ações pendentes. O contexto fica aberto para
      // salvar o trace. Aguarde o trabalho antes de finalizar os artefatos.
      await Promise.allSettled((context?.pages() || [page]).map((tab) => tab.close({ runBeforeUnload: false })));
      await workPromise?.catch(() => {});
      result.observations.push("A página foi fechada ao atingir o limite. As capturas anteriores preservam o último progresso.");
    } else if (harness && page && !page.isClosed()) {
      try { await harness.capture("Falha ou bloqueio observado"); }
      catch (captureError) { incomplete("Captura da falha", captureError); }
    }
  } finally {
    clearTimeout(timer);
    // Após timeout, não disputar ações com o roteiro ainda pendente: encerre o contexto.
    if (!timedOut && appLoaded && harness && !page.isClosed()) {
      try { await harness.exportEvents(scenario.id); }
      catch (error) { if (error.name === "CheckFailed") result.status = "fail"; else incomplete("Exportação de eventos CSV", error); }
    } else if (timedOut) {
      result.observations.push("Exportação de eventos não tentada após timeout para não sobrepor comandos de interface.");
    }
    if (context && traceStarted) {
      try { await context.tracing.stop({ path: path.join(absolute, "trace.zip") }); add("trace", "Registro técnico da navegação", "trace.zip"); }
      catch (error) { incomplete("Gravação do trace", error); }
    }
    if (context) {
      try { await context.close(); }
      catch (error) { incomplete("Encerramento do contexto", error); }
    }
    for (let videoIndex = 0; videoIndex < videos.length; videoIndex += 1) {
      try {
        const videoName = videoIndex === 0 ? "video.webm" : `video-aba-${videoIndex + 1}.webm`;
        await videos[videoIndex].saveAs(path.join(absolute, videoName));
        add("video", `Vídeo da execução, aba ${videoIndex + 1}`, videoName);
        await videos[videoIndex].delete();
      } catch (error) { incomplete("Gravação do vídeo", error); }
    }
    await fs.rmdir(path.join(absolute, "video-temp")).catch(() => {});
    if (logs.some((item) => ["console-error", "requestfailed", "http-error"].includes(item.type))) {
      result.observations.push("Foram registrados erros de console ou rede; consultar logs.json. Eles podem incluir recursos não essenciais e precisam de análise.");
      if (result.status === "pass") result.status = "partial";
    }
    await fs.writeFile(path.join(absolute, "logs.json"), JSON.stringify(logs, null, 2), "utf8");
    add("log", "Console e falhas de rede", "logs.json");
    result.finishedAt = new Date().toISOString();
    result.durationMs = Date.now() - started;
    await fs.writeFile(path.join(absolute, "resultado.json"), JSON.stringify(result, null, 2), "utf8");
    add("metadata", "Resultado técnico do cenário", "resultado.json");
  }
  return result;
}

async function main() {
  const options = argumentsFor(process.argv.slice(2));
  if (options.help) { help(); return; }
  if (options.list) { scenarios.forEach((s) => console.log(`[${s.group}] ${s.id}\n  ${s.title}`)); return; }
  const selected = options.scenario ? options.scenario.split(",").map((id) => {
    const found = scenarios.find((s) => s.id === id.trim());
    if (!found) throw new Error(`Cenário desconhecido: ${id}. Consulte --list.`);
    return found;
  }) : scenarios.filter((s) => options.suite === "completa" || (options.suite === "tcc" ? s.group !== "base" : s.group === options.suite));
  if (!selected.length) throw new Error("Não há cenários selecionados.");
  let playwright;
  try { playwright = require("playwright"); }
  catch { throw new Error("Instale a dependência dentro desta pasta com npm.cmd install. Depois use npx.cmd playwright install chromium."); }
  const sizes = [{ width: 360, height: 640 }, { width: 375, height: 812 }, { width: 412, height: 915 }, { width: 1280, height: 860 }];
  const settingsFor = (scenario, index) => {
    const screen = options.desktop ? sizes[3] : (scenario.group === "personas" ? sizes[index % sizes.length] : sizes[1]);
    const theme = options.theme === "mixed" ? (scenario.group === "personas" ? ["light", "dark", "auto"][index % 3] : "light") : options.theme;
    return (options.matrix ? sizes : [screen]).map((viewport) => ({ id: `${viewport.width}-${theme}`, viewport, theme }));
  };
  const browserNames = options.browser === "all" ? ["chromium", "firefox", "webkit"] : [options.browser];
  const runId = `r-${new Date().toISOString().replace(/[-:.TZ]/g, "")}-${randomBytes(2).toString("hex")}`;
  const outputDir = path.join(__dirname, "resultados", runId);
  await fs.mkdir(outputDir, { recursive: true });
  const target = new URL(options.url);
  target.searchParams.set("relogio", SERVICE_CLOCK);
  const runInfo = {
    id: runId, startedAt: new Date().toISOString(), finishedAt: null, targetUrl: target.href,
    expectedCommit: options.skipBuild ? null : options.expectedCommit, serviceClock: `${SERVICE_CLOCK} America/Sao_Paulo`,
    nodeVersion: process.version, playwrightVersion: require("playwright/package.json").version,
    platform: `${os.platform()} ${os.release()} ${os.arch()}`, limitations: LIMITATIONS,
    suite: options.suite, gravacaoTecnica: Boolean(options.gravacaoTecnica), packageVersion: "2.0.0", manualCaseM01: MANUAL_M01, reportedCases: CASES,
    scopeSummary: "Avaliação por perfis de ensaio e roteiros de regressão. Perfis, casos técnicos, dispositivos e participação humana têm contagens distintas.",
  };
  const results = [];
  console.log(`\nSeu Zé | execução automatizada\nAlvo: ${target.href}\nSaída: ${outputDir}\n`);
  console.log("Dados fictícios e pagamentos simulados. Não interaja com a janela durante o roteiro.\n");
  console.log("Conferindo os arquivos públicos para identificar a publicação...");
  const publicDir = path.resolve(__dirname, "../public");
  const local = options.localBuild ? await prepareLocalBuild(publicDir) : null;
  const verifyLocal = async (stage) => {
    const request = await playwright.request.newContext();
    try { return await local.verify({ request, baseUrl: target.href, outputDir: path.join(outputDir, stage) }); }
    finally { await request.dispose(); }
  };
  if (local) {
    runInfo.buildVerification = await identifyLocalBuild({ outputDir, local, verifyLocal });
  } else if (options.skipBuild) {
    runInfo.buildVerification = { status: "partial", reason: "Comparação dispensada por --skip-build", sourceCommit: null };
    await fs.writeFile(path.join(outputDir, "publicacao.json"), JSON.stringify(runInfo.buildVerification, null, 2));
  } else {
    const request = await playwright.request.newContext();
    try { runInfo.buildVerification = await verifyBuild({ request, baseUrl: options.url, outputDir, expectedCommit: options.expectedCommit }); }
    catch (error) {
      runInfo.buildVerification = { status: "partial", reason: error.message, sourceCommit: null, requestedCommit: options.expectedCommit };
      await fs.writeFile(path.join(outputDir, "publicacao.json"), JSON.stringify(runInfo.buildVerification, null, 2));
    } finally { await request.dispose(); }
  }
  console.log(`Identificação por conteúdo: ${runInfo.buildVerification.status}\n`);
  let ordinal = 0;
  for (const browserName of browserNames) {
    let browser;
    try { browser = await playwright[browserName].launch({ headless: options.headless, timeout: 45000 }); }
    catch (error) {
      for (const [index, scenario] of selected.entries()) for (const profile of settingsFor(scenario, index)) results.push({
        id: `${browserName}-${profile.id}-${scenario.id}`, title: scenario.title, persona: scenario.persona,
        browser: browserName, viewport: profile.viewport, status: "blocked", startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: 0,
        build: "não lida", checks: [], observations: [`Instale o motor: npx.cmd playwright install ${browserName}`], errors: [error.message], artifacts: [], sourceFeedback: scenario.sourceFeedback || [],
        group: scenario.group, personaIds: scenario.personaIds || [], personaDetails: personas.filter((p) => (scenario.personaIds || []).includes(p.id)), requirements: scenario.requirements || [], cases: scenario.cases || [], preparation: scenario.preparation, theme: profile.theme,
      });
      console.error(`[BLOQUEADO] ${browserName}: ${error.message}\n`);
      continue;
    }
    try {
      for (const [index, scenario] of selected.entries()) for (const profile of settingsFor(scenario, index)) {
        console.log(`[INÍCIO] ${browserName} / ${profile.id} / ${scenario.id}`);
        const result = await executeScenario({ browser, browserName, profile, scenario, options, outputDir, targetUrl: target.href, ordinal: ++ordinal, buildVerification: { status: runInfo.buildVerification.status, sourceCommit: runInfo.buildVerification.sourceCommit, candidateId: runInfo.buildVerification.candidateId ?? null, evidence: "publicacao.json" } });
        results.push(result);
        console.log(`[${STATUS[result.status]}] ${scenario.title} (${Math.round(result.durationMs / 1000)}s)`);
        if (result.errors.length) console.log(`  ${result.errors[0].split("\n")[0]}`);
        // Checkpoint sem vídeo em aberto: permite recuperar resultados já concluídos se houver interrupção.
        await writeCheckpoint(outputDir, runInfo, results);
      }
    } finally { await browser.close(); }
  }
  const report = await finalizeRun({ outputDir, runInfo, results, local, verifyLocal, publicDir });
  console.log(`\nConcluído: ${report.summary.pass} aprovado(s), ${report.summary.partial} parcial(is), ${report.summary.fail} falha(s), ${report.summary.blocked} bloqueado(s).`);
  console.log(`Relatório: ${report.htmlPath}\nZIP para enviar no chat: ${report.zipPath}\n`);
  if (report.zipSize > 45 * 1024 * 1024) console.log("O ZIP ficou grande. Se o chat não aceitar, envie primeiro resultados.json e as capturas dos casos com falha, ou execute um cenário por vez com --scenario ID.");
  if (report.summary.fail || report.summary.blocked) process.exitCode = 1;
  else if (report.summary.partial) process.exitCode = 2;
}

if (require.main === module) {
  main().catch((error) => { console.error(`\nNão foi possível concluir: ${error.message}\n`); process.exitCode = 1; });
}

module.exports = { identifyLocalBuild, writeCheckpoint, finalizeRun };
