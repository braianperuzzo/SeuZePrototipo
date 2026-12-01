"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

function safeName(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 85) || "etapa";
}

function createHarness({ page, result, outputDir, artifactDir }) {
  let sequence = 0;
  const snapshots = [];
  const absolute = path.join(outputDir, artifactDir);
  const rel = (file) => path.posix.join(artifactDir, file);
  const add = (kind, label, file) => {
    const relative = rel(file);
    if (!result.artifacts.some((item) => item.path === relative)) result.artifacts.push({ kind, label, path: relative });
  };
  const h = { page };

  h.check = (name, condition, detail = "") => {
    result.checks.push({ name, status: condition ? "pass" : "fail", detail: String(detail) });
    if (!condition) {
      const error = new Error(`${name}${detail ? `: ${detail}` : ""}`);
      error.name = "CheckFailed";
      throw error;
    }
  };
  h.note = (message) => result.observations.push(String(message));
  h.partial = (message) => {
    if (result.status !== "fail" && result.status !== "blocked") result.status = "partial";
    h.note(message);
  };
  h.state = () => page.evaluate(() => ({
    sessao: window.SeuZe.app.sessao(),
    estadoDemo: window.SeuZe.app.estadoDemo(),
    perspectiva: window.SeuZe.app.perspectiva(),
  }));
  h.readText = () => page.locator("#mensagens").innerText();
  h.settle = async () => {
    for (let round = 0; round < 40; round += 1) {
      await page.waitForTimeout(15);
      if (await page.evaluate(() => window.SeuZe.app.filasVazias())) {
        await page.clock.runFor(500);
        return;
      }
      await page.clock.runFor(2100);
    }
    throw new Error("As respostas do protótipo não terminaram dentro do limite do roteiro.");
  };
  h.send = async (message) => {
    await page.locator("#campo").fill(message);
    await page.locator("#campo").press("Enter");
    await h.settle();
  };
  h.click = async (name, scope = page) => {
    await scope.getByRole("button", { name, exact: typeof name === "string" }).last().click();
    await h.settle();
  };
  h.openPanel = async () => {
    const panel = page.locator("#demo-painel");
    if (!(await panel.isVisible())) await page.locator("#barra-demo-abrir").click();
    await panel.waitFor();
  };
  h.closePanel = async () => {
    const panel = page.locator("#demo-painel");
    if (await panel.isVisible()) {
      await panel.getByRole("button", { name: "Fechar controles de demonstração", exact: true }).click();
    }
  };
  h.panelButton = async (name) => {
    await h.openPanel();
    const panel = page.locator("#demo-painel");
    const target = panel.getByRole("button", { name, exact: typeof name === "string" }).first();
    if (!(await target.isVisible())) {
      const advanced = panel.locator("#demo-avancado");
      if (!(await advanced.evaluate((element) => element.open))) await advanced.locator("summary").click();
    }
    return target;
  };
  h.control = async (name) => {
    await (await h.panelButton(name)).click();
    await h.settle();
    await h.closePanel();
  };
  h.participant = async () => {
    await h.control("Roteiro");
    const selected = await page.evaluate(() => window.SeuZe.app.sessao().rodada.participante);
    if (selected !== "script") throw new Error(`Participante do teste deveria ser script, observado: ${selected}`);
  };
  h.scenario = async (title) => {
    await h.control(new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    await h.participant();
  };
  h.finishFlow = async (name) => {
    await page.locator("#flow").getByRole("button", { name, exact: true }).click();
    await page.waitForFunction(() => {
      const flow = document.querySelector("#flow");
      const button = flow?.querySelector(".flow-botao-principal");
      return !flow?.open || !button || button.getAttribute("aria-busy") !== "true";
    }, null, { timeout: 20000 });
    await h.settle();
  };
  h.closeRecovery = async () => {
    const modal = page.locator("#confirmar");
    await modal.locator(".dialogo-codigo").waitFor({ timeout: 20000 });
    const code = await modal.locator(".dialogo-codigo").innerText();
    h.check("Código de recuperação gerado no formato esperado", /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}$/.test(code));
    await modal.getByRole("button", { name: "Anotei", exact: true }).click();
    await h.settle();
  };
  h.capture = async (label) => {
    const index = String(++sequence).padStart(2, "0");
    const file = `${index}-${safeName(label)}.png`;
    await fs.mkdir(absolute, { recursive: true });
    await page.screenshot({
      path: path.join(absolute, file), fullPage: true, animations: "disabled", timeout: 15000,
      mask: [page.locator('input[type="password"]'), page.locator(".dialogo-codigo")],
    });
    add("image", label, file);
    const text = await page.locator("#mensagens").innerText().catch(() => "Histórico não disponível nesta tela.");
    const perspective = await page.evaluate(() => window.SeuZe?.app?.perspectiva?.()).catch(() => null);
    snapshots.push({ label, path: rel(file), capturedAt: new Date().toISOString(), url: page.url(), perspective, text });
    // Histórico rolável do chat não fica inteiro numa captura de página.
    await h.writeTranscript();
    return rel(file);
  };
  h.writeTranscript = async () => {
    await fs.mkdir(absolute, { recursive: true });
    const header = "Execução automatizada com dados fictícios. Não representa sessão de uma pessoa.\nHorários deste arquivo: relógio real do computador executor.\n\n";
    const body = snapshots.map((item) => `ETAPA: ${item.label}\nHora real: ${item.capturedAt}\nPerspectiva: ${item.perspective || "indisponível"}\nURL: ${item.url}\nImagem: ${item.path}\n\n${item.text}\n`).join("\n====================\n\n");
    await fs.writeFile(path.join(absolute, "historico.txt"), header + body, "utf8");
    await fs.writeFile(path.join(absolute, "capturas.json"), JSON.stringify(snapshots.map(({ text, ...item }) => item), null, 2), "utf8");
    add("transcript", "Histórico das conversas por etapa", "historico.txt");
    add("metadata", "Índice e horários reais das capturas", "capturas.json");
  };
  h.exportEvents = async () => {
    // Alguns diagnósticos terminam no formulário ainda não enviado. Registrar
    // sua tela antes de fechá-lo pela UI para acessar os controles Demo.
    const flow = page.locator("#flow");
    if (await flow.evaluate((element) => element.open)) {
      await flow.getByRole("button", { name: "Fechar", exact: true }).click();
      const confirmExit = page.locator("#flow-sair");
      if (await confirmExit.isVisible()) await confirmExit.getByRole("button", { name: "Sair", exact: true }).click();
      await page.waitForFunction(() => !document.querySelector("#flow").open);
      await h.settle();
      h.note("Após a captura final, o formulário foi fechado pela interface para permitir exportar os eventos. Esse encerramento técnico pode constar no CSV.");
    }
    const target = await h.panelButton("Exportar eventos (CSV)");
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      target.click(),
    ]);
    await download.saveAs(path.join(absolute, "eventos.csv"));
    add("csv", "Eventos exportados pelo protótipo", "eventos.csv");
    await h.closePanel();
  };
  return h;
}

module.exports = { createHarness, safeName };
