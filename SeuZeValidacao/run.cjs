"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { randomBytes } = require("node:crypto");
const { writeReport } = require("./lib/report.cjs");
const { createHarness } = require("./lib/browser.cjs");
const scenarios = require("./scenarios.cjs");

const EXPECTED_COMMIT = "cbb59deae90bee144e530270eaa9f1b21b4a7894";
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
  "Uma jornada integral Bruno/Lia e uma contestação com cenário preparado são executadas. A contestação preparada não comprova outra jornada integral.",
  "O risco de pagamento por fora da plataforma continua como hipótese de negócio a avaliar; testes de interface não o validam.",
  "Firefox aqui repete estes roteiros; não substitui a suíte específica de recuperação de acesso ainda pendente no histórico.",
];

function argumentsFor(argv) {
  const options = { browser: "chromium", desktop: false, matrix: false, headless: false, list: false, help: false, url: DEFAULT_URL, expectedCommit: EXPECTED_COMMIT, scenario: null, timeout: 180000 };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (["--desktop", "--matrix", "--headless", "--list", "--help"].includes(flag)) options[flag.slice(2)] = true;
    else if (["--browser", "--url", "--expected-commit", "--scenario", "--timeout"].includes(flag)) {
      const value = argv[++i];
      if (!value || value.startsWith("--")) throw new Error(`Informe o valor de ${flag}.`);
      options[flag === "--expected-commit" ? "expectedCommit" : flag.slice(2)] = value;
    } else throw new Error(`Opção desconhecida: ${flag}. Use --help.`);
  }
  if (!["chromium", "firefox", "webkit", "all"].includes(options.browser)) throw new Error("Navegador deve ser chromium, firefox, webkit ou all.");
  options.timeout = Number(options.timeout);
  if (!Number.isFinite(options.timeout) || options.timeout < 10000 || options.timeout > 600000) throw new Error("--timeout deve estar entre 10000 e 600000 milissegundos.");
  const url = new URL(options.url);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Use uma URL HTTP(S) sem credenciais.");
  options.url = url.href;
  return options;
}

function help() {
  console.log(`Seu Zé V5: testes e evidências\n\nUso: node run.cjs [opções]\n  --list                    Lista os cenários sem abrir navegador\n  --desktop                 Tela 1366 x 900 (padrão 375 x 812)\n  --matrix                  Repete em tela estreita e desktop\n  --browser NOME            chromium (padrão), firefox, webkit ou all\n  --headless                Executa sem janela visível\n  --scenario ID,ID          Executa apenas os cenários informados\n  --url URL                 Alvo explícito (padrão ${DEFAULT_URL})\n  --expected-commit SHA     Referência para conferir versão publicada\n  --timeout MILISSEGUNDOS   Limite por cenário (padrão 180000)\n\nSaída: pasta resultados e ZIP da rodada. Não importa seu perfil pessoal do navegador.`);
}

async function executeScenario({ browser, browserName, profile, scenario, options, outputDir, targetUrl }) {
  const started = Date.now();
  const result = {
    id: `${browserName}-${profile.id}-${scenario.id}`, title: scenario.title, persona: scenario.persona,
    browser: `${browserName} ${browser.version()}`, viewport: { ...profile.viewport }, status: "pass",
    startedAt: new Date(started).toISOString(), finishedAt: null, durationMs: 0, build: "não lida",
    checks: [], observations: [], errors: [], artifacts: [], sourceFeedback: scenario.sourceFeedback || [],
  };
  const artifactDir = path.posix.join("casos", result.id);
  const absolute = path.join(outputDir, artifactDir);
  await fs.mkdir(absolute, { recursive: true });
  let context, page, harness, video, workPromise, traceStarted = false, timer, timedOut = false, appLoaded = false;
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
      viewport: profile.viewport, locale: "pt-BR", timezoneId: "America/Sao_Paulo", colorScheme: "light",
      reducedMotion: "reduce", acceptDownloads: true, deviceScaleFactor: 1,
      recordVideo: { dir: path.join(absolute, "video-temp"), size: profile.viewport },
    });
    await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
    traceStarted = true;
    page = await context.newPage();
    video = page.video();
    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(45000);
    page.on("pageerror", (error) => { pageErrors.push(error.message); log("pageerror", error.message); });
    page.on("console", (message) => { if (["error", "warning"].includes(message.type())) log(`console-${message.type()}`, message.text()); });
    page.on("requestfailed", (request) => log("requestfailed", `${request.method()} ${request.url()} ${request.failure()?.errorText || ""}`));
    page.on("response", (response) => { if (response.status() >= 400) log("http-error", `${response.status()} ${response.url()}`); });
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
        harness.partial("O site informa versão local. A execução é válida para a interface observada, mas o commit da publicação não pôde ser confirmado.");
      } else if (!options.expectedCommit.startsWith(result.build) && !result.build.startsWith(options.expectedCommit)) {
        harness.partial(`Versão observada ${result.build}; referência ${options.expectedCommit}. Conferir a publicação antes de atribuir o resultado ao build de referência.`);
      }
      await harness.participant();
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
      await page.close({ runBeforeUnload: false }).catch(() => {});
      await workPromise?.catch(() => {});
      result.observations.push("A página foi fechada ao atingir o limite. As capturas anteriores, o vídeo e o trace preservam o último progresso; não foi produzida uma captura concorrente após o timeout.");
    } else if (harness && page && !page.isClosed()) {
      try { await harness.capture("Falha ou bloqueio observado"); }
      catch (captureError) { incomplete("Captura da falha", captureError); }
    }
  } finally {
    clearTimeout(timer);
    // Após timeout, não disputar ações com o roteiro ainda pendente: encerre o contexto.
    if (!timedOut && appLoaded && harness && !page.isClosed()) {
      try { await harness.exportEvents(); }
      catch (error) { incomplete("Exportação de eventos CSV", error); }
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
    if (video) {
      try {
        await video.saveAs(path.join(absolute, "video.webm"));
        add("video", "Vídeo da execução automatizada", "video.webm");
        await video.delete();
        await fs.rmdir(path.join(absolute, "video-temp")).catch(() => {});
      } catch (error) { incomplete("Gravação do vídeo", error); }
    }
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
  if (options.list) { scenarios.forEach((s) => console.log(`${s.id}\n  ${s.title}`)); return; }
  const selected = options.scenario ? options.scenario.split(",").map((id) => {
    const found = scenarios.find((s) => s.id === id.trim());
    if (!found) throw new Error(`Cenário desconhecido: ${id}. Consulte --list.`);
    return found;
  }) : scenarios;
  if (!selected.length) throw new Error("Não há cenários selecionados.");
  let playwright;
  try { playwright = require("playwright"); }
  catch { throw new Error("Instale a dependência dentro desta pasta com npm.cmd install. Depois use npx.cmd playwright install chromium."); }
  const profiles = options.matrix
    ? [{ id: "estreito", viewport: { width: 375, height: 812 } }, { id: "desktop", viewport: { width: 1366, height: 900 } }]
    : [{ id: options.desktop ? "desktop" : "estreito", viewport: options.desktop ? { width: 1366, height: 900 } : { width: 375, height: 812 } }];
  const browserNames = options.browser === "all" ? ["chromium", "firefox", "webkit"] : [options.browser];
  const runId = `rodada-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}`;
  const outputDir = path.join(__dirname, "resultados", runId);
  await fs.mkdir(outputDir, { recursive: true });
  const target = new URL(options.url);
  target.searchParams.set("relogio", SERVICE_CLOCK);
  const runInfo = {
    id: runId, startedAt: new Date().toISOString(), finishedAt: null, targetUrl: target.href,
    expectedCommit: options.expectedCommit, serviceClock: `${SERVICE_CLOCK} America/Sao_Paulo`,
    nodeVersion: process.version, playwrightVersion: require("playwright/package.json").version,
    platform: `${os.platform()} ${os.release()} ${os.arch()}`, limitations: LIMITATIONS,
  };
  const results = [];
  console.log(`\nSeu Zé V5 | execução automatizada\nAlvo: ${target.href}\nSaída: ${outputDir}\n`);
  console.log("Dados fictícios e pagamentos simulados. Não interaja com a janela durante o roteiro.\n");
  for (const browserName of browserNames) {
    let browser;
    try { browser = await playwright[browserName].launch({ headless: options.headless, timeout: 45000 }); }
    catch (error) {
      for (const profile of profiles) for (const scenario of selected) results.push({
        id: `${browserName}-${profile.id}-${scenario.id}`, title: scenario.title, persona: scenario.persona,
        browser: browserName, viewport: profile.viewport, status: "blocked", startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), durationMs: 0,
        build: "não lida", checks: [], observations: [`Instale o motor: npx.cmd playwright install ${browserName}`], errors: [error.message], artifacts: [], sourceFeedback: scenario.sourceFeedback || [],
      });
      console.error(`[BLOQUEADO] ${browserName}: ${error.message}\n`);
      continue;
    }
    try {
      for (const profile of profiles) for (const scenario of selected) {
        console.log(`[INÍCIO] ${browserName} / ${profile.id} / ${scenario.id}`);
        const result = await executeScenario({ browser, browserName, profile, scenario, options, outputDir, targetUrl: target.href });
        results.push(result);
        console.log(`[${STATUS[result.status]}] ${scenario.title} (${Math.round(result.durationMs / 1000)}s)`);
        if (result.errors.length) console.log(`  ${result.errors[0].split("\n")[0]}`);
        // Checkpoint sem vídeo em aberto: permite recuperar resultados já concluídos se houver interrupção.
        await fs.writeFile(path.join(outputDir, "checkpoint.json"), JSON.stringify({ runInfo, results }, null, 2), "utf8");
      }
    } finally { await browser.close(); }
  }
  runInfo.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(outputDir, "checkpoint.json"), JSON.stringify({ runInfo, results }, null, 2), "utf8");
  const report = await writeReport({ outputDir, runInfo, results });
  console.log(`\nConcluído: ${report.summary.pass} aprovado(s), ${report.summary.partial} parcial(is), ${report.summary.fail} falha(s), ${report.summary.blocked} bloqueado(s).`);
  console.log(`Relatório: ${report.htmlPath}\nZIP para enviar no chat: ${report.zipPath}\n`);
  if (report.zipSize > 45 * 1024 * 1024) console.log("O ZIP ficou grande. Se o chat não aceitar, envie primeiro resultados.json e as capturas dos casos com falha, ou execute um cenário por vez com --scenario ID.");
  if (report.summary.fail || report.summary.blocked) process.exitCode = 1;
  else if (report.summary.partial) process.exitCode = 2;
}

main().catch((error) => { console.error(`\nNão foi possível concluir: ${error.message}\n`); process.exitCode = 1; });
